import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { createPricer } from "../_shared/printcom-batch.ts";

function harness(batch: { status: number; body: unknown }, single: number) {
  const calls: string[] = [];
  const price = createPricer({
    env: () => "x", now: () => 0,
    request: async (url) => {
      calls.push(url);
      if (url.includes("/batch/prices")) return { status: batch.status, body: JSON.stringify(batch.body) };
      return { status: 200, body: JSON.stringify({ totalPrice: single }) };
    },
  });
  return { price, calls };
}
const R = (sku: string) => ({ sku, options: { copies: 100 }, deliveryPromise: 0 });

Deno.test("une seule configuration : calcul simple, pas de batch", async () => {
  const h = harness({ status: 200, body: {} }, 18.28);
  assertEquals(await h.price([R("a")]), [{ supplierHT: 18.28, error: undefined }]);
  assertEquals(h.calls.some((c) => c.includes("batch")), false);
});

Deno.test("plusieurs configurations : un appel batch, montants en centimes convertis exactement", async () => {
  const h = harness({ status: 200, body: { responses: [{ price: { price: 1828 } }, { price: { price: 4510 } }] } }, 18.28);
  assertEquals(await h.price([R("a"), R("b")]), [{ supplierHT: 18.28 }, { supplierHT: 45.1 }]);
  assertEquals(h.calls.filter((c) => c.includes("batch")).length, 1);
});

Deno.test("montant batch différent du prix unitaire : batch ignoré, aucun prix faussé", async () => {
  const h = harness({ status: 200, body: { responses: [{ price: { price: 2000 } }, { price: { price: 4510 } }] } }, 18.28);
  assertEquals((await h.price([R("a"), R("b")])).map((r) => r.supplierHT), [18.28, 18.28]);
});

Deno.test("batch en 429 : aucun calcul unitaire en rafale", async () => {
  const h = harness({ status: 429, body: {} }, 18.28);
  assertEquals((await h.price([R("a"), R("b")])).map((r) => r.error), ["HTTP 429", "HTTP 429"]);
  assertEquals(h.calls.length, 1);
});

Deno.test("batch price including urgency_price is calibrated against the single price", async () => {
  const calls: string[] = [];
  const price = createPricer({
    env: () => "k", now: () => 0,
    request: async (url) => {
      calls.push(url);
      if (url.includes("batch")) return { status: 200, body: JSON.stringify({ responses: [
        { price: { price: 3223, urgency_price: 595 } }, { price: { price: 3191, urgency_price: 595 } }] }) };
      return { status: 200, body: JSON.stringify({ prices: { salesPrice: 26.28 } }) };
    },
  });
  const r = await price([{ sku: "a", options: {}, deliveryPromise: 0 }, { sku: "b", options: {}, deliveryPromise: 0 }]);
  assertEquals(r.map((x) => x.supplierHT), [26.28, 25.96]);
  assertEquals(calls.length, 2);
});
