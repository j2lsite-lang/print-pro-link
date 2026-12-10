// Print.com GET cache + 429 handling, isolated for testing with fake fetch/clock/store.
export interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, body: string): Promise<void>;
}
export interface Deps {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  store?: Store; // persistent copy that survives restarts
}
export const defaultDeps: Deps = {
  fetch: (u, i) => fetch(u, i),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => Date.now(),
};
export const CACHE_TTL_MS = 10 * 60 * 1000;
export const MAX_RETRIES = 3;
export const MAX_WAIT_MS = 5000;
/** Global pause after a 429 without Retry-After that survived the retries. */
export const DEFAULT_COOLDOWN_MS = 60 * 1000;
export type Result = { status: number; body: string; source: "network" | "cache" | "stale" };

export function createFetcher(deps: Deps = defaultDeps) {
  const cache = new Map<string, { body: string; expires: number }>();
  const inflight = new Map<string, Promise<Result>>();
  // No Print.com call at all before this instant (shared by every visitor of this instance).
  let blockedUntil = 0;
  // One retry sequence at a time: other requests wait for its outcome instead of retrying too.
  let retrying: Promise<void> | null = null;

  async function network(url: string, init: RequestInit): Promise<{ status: number; body: string }> {
    if (retrying) await retrying;
    if (deps.now() < blockedUntil) return { status: 429, body: "" };
    let res = await deps.fetch(url, init);
    if (res.status !== 429) return { status: res.status, body: await res.text() };
    if (retrying) {
      // Another request is already retrying: follow its outcome instead of retrying in parallel.
      await res.body?.cancel();
      await retrying;
      if (deps.now() < blockedUntil) return { status: 429, body: "" };
      res = await deps.fetch(url, init);
      return { status: res.status, body: await res.text() };
    }
    let release!: () => void;
    retrying = new Promise((r) => (release = r));
    try {
      for (let attempt = 0; res.status === 429 && attempt < MAX_RETRIES; attempt++) {
        await res.body?.cancel();
        const ra = Number(res.headers.get("retry-after"));
        if (ra * 1000 > MAX_WAIT_MS) {
          blockedUntil = deps.now() + ra * 1000;
          return { status: 429, body: "" };
        }
        await deps.sleep(ra > 0 ? ra * 1000 : 800 * 2 ** attempt);
        res = await deps.fetch(url, init);
      }
      if (res.status === 429) {
        await res.body?.cancel();
        const ra = Number(res.headers.get("retry-after"));
        blockedUntil = deps.now() + (ra > 0 ? ra * 1000 : DEFAULT_COOLDOWN_MS);
        return { status: 429, body: "" };
      }
      return { status: res.status, body: await res.text() };
    } finally {
      retrying = null;
      release();
    }
  }

  async function stale(key: string, mem?: { body: string }): Promise<string | null> {
    if (mem) return mem.body;
    try { return (await deps.store?.get(key)) ?? null; } catch { return null; }
  }

  async function run(key: string | null, url: string, init: RequestInit, live = false): Promise<Result> {
    if (!key) return { ...(await network(url, init)), source: "network" };
    const hit = cache.get(key);
    // live = product sheets: always fetched from Print.com; the copy only serves as 429/5xx fallback.
    if (!live && hit && hit.expires > deps.now()) return { status: 200, body: hit.body, source: "cache" };
    const r = await network(url, init);
    if (r.status === 200) {
      cache.set(key, { body: r.body, expires: deps.now() + CACHE_TTL_MS });
      deps.store?.set(key, r.body).catch(() => {});
      return { ...r, source: "network" };
    }
    if (r.status === 429 || r.status >= 500) {
      const body = await stale(key, hit);
      if (body !== null) {
        cache.set(key, { body, expires: hit?.expires ?? 0 });
        return { status: 200, body, source: "stale" };
      }
    }
    return { ...r, source: "network" };
  }

  /** key = null for non-cacheable calls (prices, shipping, orders): always live. */
  return function get(key: string | null, url: string, init: RequestInit, opts: { live?: boolean } = {}): Promise<Result> {
    if (!key) return run(null, url, init);
    const p = inflight.get(key);
    if (p) return p;
    const np = run(key, url, init, !!opts.live).finally(() => inflight.delete(key));
    inflight.set(key, np);
    return np;
  };
}
