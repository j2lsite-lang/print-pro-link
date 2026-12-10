// Print.com price calculations, grouped with POST platform /products/batch/prices
// when several configurations are needed (https://developer.print.com/reference/batch-calculate-prices).
// A single configuration keeps the documented POST /products/{sku}/price.
// Batch amounts are only trusted after one per-instance calibration against the
// single-price endpoint (same configuration, identical HT amount required).
export interface PriceRequest { sku: string; options: Record<string, string | number | boolean>; deliveryPromise: number }
export interface PriceOutcome { supplierHT: number | null; error?: string }
export type Requester = (url: string, init: RequestInit) => Promise<{ status: number; body: string }>;
export interface BatchDeps { request: Requester; env: (k: string) => string | undefined; now: () => number }

export const MAX_BATCH = 500;
const API = "https://api.print.com";

export function singleSupplierPrice(r: any): number {
  if (!r) return 0;
  if (r.price?.totalPrice != null) return Number(r.price.totalPrice) || 0;
  if (r.totalPrice != null) return Number(r.totalPrice) || 0;
  if (r.prices?.salesPrice != null) return Number(r.prices.salesPrice) || 0;
  if (r.prices?.productPrice != null) return Number(r.prices.productPrice) || 0;
  if (r.prices?.normalPrice != null) return Number(r.prices.normalPrice) || 0;
  return 0;
}
const parse = (s: string) => { try { return JSON.parse(s); } catch { return null; } };

export function createPricer(deps: BatchDeps) {
  let scale: number | null = null; // EUR per batch unit, calibrated once
  let lessUrgency = false; // observed 2026-12-10: batch `price` = single salesPrice + urgency_price
  let batchOffUntil = 0;
  let bearer: { token: string; exp: number } | null = null;
  const headers = (auth: string) => ({ Authorization: auth, "Accept-Language": "fr-FR", "Content-Type": "application/json" });
  const keyAuth = () => `PrintApiKey ${deps.env("PRINTCOM_API_KEY")}`;

  async function single(r: PriceRequest): Promise<PriceOutcome & { status: number }> {
    const res = await deps.request(`${API}/products/${encodeURIComponent(r.sku)}/price`, {
      method: "POST", headers: headers(keyAuth()),
      body: JSON.stringify({ sku: r.sku, options: r.options, deliveryPromise: r.deliveryPromise }),
    });
    const v = res.status === 200 ? singleSupplierPrice(parse(res.body)) : 0;
    return Number.isFinite(v) && v > 0 ? { supplierHT: v, status: res.status } : { supplierHT: null, error: `HTTP ${res.status}`, status: res.status };
  }

  async function login(): Promise<string | null> {
    if (bearer && bearer.exp > deps.now()) return bearer.token;
    const username = deps.env("PRINTCOM_USERNAME"), password = deps.env("PRINTCOM_PASSWORD");
    if (!username || !password) return null;
    const res = await deps.request(`${API}/login`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credentials: { username, password } }),
    });
    const t = res.status === 200 ? parse(res.body) : null;
    const token = typeof t === "string" ? t : res.status === 200 ? res.body.replace(/^"|"$/g, "").trim() : "";
    if (!token) return null;
    bearer = { token, exp: deps.now() + 150 * 3600 * 1000 }; // documented validity: 168 h
    return token;
  }

  async function postBatch(chunk: PriceRequest[]) {
    const base = deps.env("PRINTCOM_PLATFORM_BASE") || "https://platform.print.com";
    const body = JSON.stringify({ requests: chunk.map((r) => ({
      sku: r.sku, options: r.options, region: "FR", currency: "EUR", delivery_promise: r.deliveryPromise,
    })) });
    let res = await deps.request(`${base}/products/batch/prices`, { method: "POST", headers: headers(keyAuth()), body });
    if (res.status === 401 || res.status === 403) {
      const token = await login();
      if (token) res = await deps.request(`${base}/products/batch/prices`, { method: "POST", headers: headers(`Bearer ${token}`), body });
    }
    return res;
  }

  async function singles(reqs: PriceRequest[]): Promise<PriceOutcome[]> {
    const out: PriceOutcome[] = [];
    for (const r of reqs) {
      const o = await single(r);
      out.push({ supplierHT: o.supplierHT, error: o.error });
      if (o.status === 429) { // stop immediately: never hammer a rate-limited API
        while (out.length < reqs.length) out.push({ supplierHT: null, error: "HTTP 429" });
        break;
      }
    }
    return out;
  }

  return async function price(reqs: PriceRequest[]): Promise<PriceOutcome[]> {
    if (reqs.length <= 1 || deps.now() < batchOffUntil) return singles(reqs);
    const out: PriceOutcome[] = [];
    for (let i = 0; i < reqs.length; i += MAX_BATCH) {
      const chunk = reqs.slice(i, i + MAX_BATCH);
      const res = await postBatch(chunk);
      if (res.status === 429) { out.push(...chunk.map(() => ({ supplierHT: null, error: "HTTP 429" }))); continue; }
      const items = res.status === 200 ? parse(res.body)?.responses : null;
      if (!Array.isArray(items) || items.length !== chunk.length) {
        console.warn(`[printcom-batch] batch unavailable (HTTP ${res.status}), single prices used`);
        batchOffUntil = deps.now() + 10 * 60 * 1000;
        out.push(...(await singles(chunk)));
        continue;
      }
      const amount = (it: any, less: boolean) => it?.error ? null : Number(it?.price?.price) - (less ? Number(it?.price?.urgency_price) || 0 : 0);
      let raw = items.map((it: any) => amount(it, lessUrgency));
      if (scale === null) {
        const idx = raw.findIndex((v: number | null) => v != null && Number.isFinite(v) && v > 0);
        if (idx >= 0) {
          const ref = await single(chunk[idx]);
          const v = ref.supplierHT;
          for (const less of [false, true]) {
            const r = amount(items[idx], less) as number;
            if (v != null && Math.abs(r - v) < 1e-6) scale = 1;
            else if (v != null && Math.abs(Math.round(r) / 100 - v) < 1e-6) scale = 0.01;
            if (scale !== null) { lessUrgency = less; raw = items.map((it: any) => amount(it, less)); break; }
          }
          if (scale === null) {
            console.warn("[printcom-batch] batch amount differs from single price, batch disabled");
            batchOffUntil = deps.now() + 60 * 60 * 1000;
            out.push(...(await singles(chunk)));
            continue;
          }
        }
      }
      out.push(...items.map((it: any, k: number) => {
        const r = raw[k];
        if (r == null || !Number.isFinite(r) || r <= 0 || scale === null) return { supplierHT: null, error: String(it?.error || "no price") };
        return { supplierHT: scale === 1 ? r : Math.round(r) / 100 };
      }));
    }
    return out;
  };
}
