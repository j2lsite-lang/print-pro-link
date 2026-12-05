// Print.com GET cache + 429 retry, isolated for testing with a fake fetch/clock.
export interface Deps {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}
export const defaultDeps: Deps = {
  fetch: (u, i) => fetch(u, i),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => Date.now(),
};
export const CACHE_TTL_MS = 10 * 60 * 1000;
export const MAX_RETRIES = 3;
export type Result = { status: number; body: string; source: "network" | "cache" | "stale" };

export function createFetcher(deps: Deps = defaultDeps) {
  const cache = new Map<string, { body: string; expires: number }>();
  const inflight = new Map<string, Promise<Result>>();

  async function network(url: string, init: RequestInit): Promise<{ status: number; body: string }> {
    let res = await deps.fetch(url, init);
    for (let attempt = 0; res.status === 429 && attempt < MAX_RETRIES; attempt++) {
      await res.body?.cancel();
      const ra = Number(res.headers.get("retry-after"));
      await deps.sleep(ra > 0 ? Math.min(ra * 1000, 5000) : 800 * 2 ** attempt);
      res = await deps.fetch(url, init);
    }
    return { status: res.status, body: await res.text() };
  }

  async function run(key: string | null, url: string, init: RequestInit): Promise<Result> {
    if (!key) return { ...(await network(url, init)), source: "network" };
    const hit = cache.get(key);
    if (hit && hit.expires > deps.now()) return { status: 200, body: hit.body, source: "cache" };
    const r = await network(url, init);
    if (r.status === 200) cache.set(key, { body: r.body, expires: deps.now() + CACHE_TTL_MS });
    else if (r.status === 429 && hit) return { status: 200, body: hit.body, source: "stale" };
    return { ...r, source: "network" };
  }

  /** key = null for non-cacheable calls (prices, shipping): always live. */
  return function get(key: string | null, url: string, init: RequestInit): Promise<Result> {
    if (!key) return run(null, url, init);
    const p = inflight.get(key);
    if (p) return p; // identical simultaneous GETs share one Print.com call
    const np = run(key, url, init).finally(() => inflight.delete(key));
    inflight.set(key, np);
    return np;
  };
}
