import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { CACHE_TTL_MS, createFetcher } from "./retry-cache.ts";

function harness(responses: Array<{ status: number; body?: string; retryAfter?: string }>) {
  let t = 0; const calls: string[] = []; const sleeps: number[] = [];
  const get = createFetcher({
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
