import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { CACHE_TTL_MS, createFetcher, DEFAULT_COOLDOWN_MS, type Store } from "./retry-cache.ts";

function harness(responses: Array<{ status: number; body?: string; retryAfter?: string }>, store?: Store) {
  let t = 0; const calls: string[] = []; const sleeps: number[] = [];
  const get = createFetcher({
    store,
    now: () => t,
    sleep: async (ms) => { sleeps.push(ms); },
    fetch: async (url) => {
      calls.push(url);
      const r = responses.shift() ?? { status: 500 };
      const h = new Headers(); if (r.retryAfter) h.set("retry-after", r.retryAfter);
      return new Response(r.body ?? "", { status: r.status, headers: h });
    },
  });
  return { get, calls, sleeps, advance: (ms: number) => { t += ms; } };
}
const U = "https://fake.test/products";

Deno.test("429 : trois nouvelles tentatives puis succès", async () => {
  const h = harness([{ status: 429 }, { status: 429 }, { status: 429 }, { status: 200, body: "[1]" }]);
  const r = await h.get("k", U, {});
  assertEquals([r.status, r.body, h.calls.length], [200, "[1]", 4]);
  assertEquals(h.sleeps, [800, 1600, 3200]);
});

Deno.test("429 : abandon après trois tentatives, aucun 5e appel", async () => {
  const h = harness([{ status: 429 }, { status: 429 }, { status: 429 }, { status: 429 }, { status: 200 }]);
  const r = await h.get("k", U, {});
  assertEquals([r.status, h.calls.length], [429, 4]);
});

Deno.test("Retry-After ≤ 5 s : attente exacte puis nouvel essai", async () => {
  const h = harness([{ status: 429, retryAfter: "2" }, { status: 429, retryAfter: "5" }, { status: 200, body: "ok" }]);
  const r = await h.get("k", U, {});
  assertEquals([h.sleeps, r.body], [[2000, 5000], "ok"]);
});

Deno.test("Retry-After > 5 s : secours immédiat, aucun appel avant la fin du délai", async () => {
  const h = harness([{ status: 200, body: "catalogue" }, { status: 429, retryAfter: "30" }, { status: 200, body: "neuf" }]);
  await h.get("k", U, {});
  h.advance(CACHE_TTL_MS + 1);
  const r = await h.get("k", U, {});
  assertEquals([r.body, r.source, h.sleeps.length, h.calls.length], ["catalogue", "stale", 0, 2]);
  h.advance(29_999);
  assertEquals((await h.get("k", U, {})).source, "stale");
  assertEquals((await h.get(null, U + "/x/price", {})).status, 429);
  assertEquals(h.calls.length, 2);
  h.advance(2);
  assertEquals([(await h.get("k", U, {})).body, h.calls.length], ["neuf", 3]);
});

Deno.test("cache de 10 minutes puis rechargement", async () => {
  const h = harness([{ status: 200, body: "v1" }, { status: 200, body: "v2" }]);
  await h.get("k", U, {});
  h.advance(CACHE_TTL_MS - 1);
  assertEquals((await h.get("k", U, {})).source, "cache");
  h.advance(2);
  const r = await h.get("k", U, {});
  assertEquals([r.body, h.calls.length], ["v2", 2]);
});

Deno.test("catalogue de secours si Print.com reste en 429", async () => {
  const h = harness([{ status: 200, body: "catalogue" }, { status: 429 }, { status: 429 }, { status: 429 }, { status: 429 }]);
  await h.get("k", U, {});
  h.advance(CACHE_TTL_MS + 1);
  const r = await h.get("k", U, {});
  assertEquals([r.status, r.body, r.source], [200, "catalogue", "stale"]);
});

Deno.test("requêtes simultanées identiques : un seul appel Print.com", async () => {
  const h = harness([{ status: 200, body: "x" }]);
  const rs = await Promise.all(Array.from({ length: 20 }, () => h.get("k", U, {})));
  assertEquals([h.calls.length, rs.every((r) => r.body === "x")], [1, true]);
});

Deno.test("prix et livraison (clé nulle) : jamais mis en cache", async () => {
  const h = harness([{ status: 200, body: "p1" }, { status: 200, body: "p2" }]);
  assertEquals((await h.get(null, U + "/x/price", {})).body, "p1");
  assertEquals((await h.get(null, U + "/x/price", {})).body, "p2");
  assertEquals(h.calls.length, 2);
});

function memStore(): Store & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, get: async (k) => data.get(k) ?? null, set: async (k, b) => { data.set(k, b); } };
}

Deno.test("copie persistante : secours servi après redémarrage", async () => {
  const store = memStore();
  const a = harness([{ status: 200, body: "fiche" }], store);
  await a.get("k", U, {});
  await Promise.resolve();
  assertEquals(store.data.get("k"), "fiche");
  // nouvelle instance (mémoire vide), Print.com en 429
  const b = harness([{ status: 429, retryAfter: "60" }], store);
  const r = await b.get("k", U, {});
  assertEquals([r.status, r.body, r.source, b.calls.length], [200, "fiche", "stale", 1]);
});

Deno.test("fiche jamais chargée + 429 : erreur 429, aucun contenu inventé", async () => {
  const h = harness([{ status: 429, retryAfter: "60" }], memStore());
  const r = await h.get("k", U, {});
  assertEquals([r.status, r.body], [429, ""]);
});

Deno.test("429 sans Retry-After : pause globale, les visites suivantes n'appellent pas Print.com", async () => {
  const h = harness([{ status: 429 }, { status: 429 }, { status: 429 }, { status: 429 }, { status: 200, body: "ok" }]);
  await h.get("a", U + "/a", {});
  assertEquals(h.calls.length, 4);
  for (const k of ["b", "c", "d"]) await h.get(k, U + "/" + k, {});
  await h.get(null, U + "/x/price", {});
  assertEquals(h.calls.length, 4);
  h.advance(DEFAULT_COOLDOWN_MS + 1);
  assertEquals((await h.get("e", U + "/e", {})).body, "ok");
  assertEquals(h.calls.length, 5);
});

Deno.test("visites simultanées pendant une série de relances : une seule série", async () => {
  const h = harness(Array(20).fill({ status: 429 }));
  await Promise.all(["a", "b", "c", "d", "e"].map((k) => h.get(k, U + "/" + k, {})));
  // 5 premiers appels simultanés + 3 relances d'une seule série (au lieu de 5 × 4 = 20)
  assertEquals(h.calls.length, 8);
});

Deno.test("fiche produit en temps réel : rechargée à chaque visite, secours conservé en 429", async () => {
  const h = harness([{ status: 200, body: "v1" }, { status: 200, body: "v2" }, { status: 429 }, { status: 429 }, { status: 429 }, { status: 429 }]);
  assertEquals((await h.get("k", U, {}, { live: true })).body, "v1");
  assertEquals((await h.get("k", U, {}, { live: true })).body, "v2");
  const r = await h.get("k", U, {}, { live: true });
  assertEquals([r.status, r.body, r.source], [200, "v2", "stale"]);
});
