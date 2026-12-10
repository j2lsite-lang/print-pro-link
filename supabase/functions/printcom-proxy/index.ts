// printcom-proxy – Proxy for Print.com API
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createFetcher, defaultDeps } from "./retry-cache.ts";
import { requireAdmin, requireUser, isAdminUser } from "../_shared/admin-auth.ts";
import { priceConfigKey } from "../_shared/price-config-key.ts";
import { createPricer, type PriceRequest } from "../_shared/printcom-batch.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};


function getApiKey(): string {
  const apiKey = Deno.env.get("PRINTCOM_API_KEY");
  if (!apiKey) throw new Error("PRINTCOM_API_KEY not configured");
  return apiKey;
}

const cacheDb = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);
// Persistent copy of public catalogue data so a restart never loses the fallback.
const printcomFetch = createFetcher({
  ...defaultDeps,
  store: {
    async get(key) {
      const { data } = await cacheDb.from("printcom_catalog_cache").select("body").eq("cache_key", key).maybeSingle();
      return data?.body ?? null;
    },
    async set(key, body) {
      await cacheDb.from("printcom_catalog_cache")
        .upsert({ cache_key: key, body, updated_at: new Date().toISOString() });
    },
  },
});

// Grouped price calculations share the same 429 protection as every other call.
const pricer = createPricer({
  request: (u, i) => printcomFetch(null, u, i),
  env: (k) => Deno.env.get(k),
  now: () => Date.now(),
});
const MAX_PUBLIC_BATCH = 50;

// Records a real customer-requested price, only when Print.com priced exactly the
// requested configuration (no option normalised), for the Merchant feed.
async function recordObservedPrice(sku: string, options: Record<string, any>, dp: number, res: Response) {
  try {
    const j = await res.json();
    const ret = j?.options || {};
    for (const k of Object.keys(options)) if (String(ret[k]) !== String(options[k])) return;
    // Same field order as the site's getSupplierPrice, so feed and page show one amount.
    const v = Number(j?.price?.totalPrice ?? j?.totalPrice ?? j?.prices?.salesPrice ?? j?.prices?.productPrice ?? j?.prices?.normalPrice);
    if (!(v > 0) || !Number.isFinite(options.copies)) return;
    const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return;
    // Key = full configuration Print.com actually priced (requested + its own resolved options).
    const full: Record<string, unknown> = { ...ret, ...options };
    await fetch(`${url}/rest/v1/merchant_price_observations`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({ sku, config_key: priceConfigKey(full, options.copies, dp), supplier_ht: v, observed_at: new Date().toISOString() }),
    });
  } catch { /* never affects the customer's price */ }
}

async function proxyRequest(
  method: string,
  path: string,
  body: unknown | null,
  lang: string,
  opts: { live?: boolean } = {},
): Promise<Response> {
  const apiKey = getApiKey();
  const apiBase = "https://api.print.com";
  const platformBase = Deno.env.get("PRINTCOM_PLATFORM_BASE") || "https://platform.print.com";

  const isPlatform = path.startsWith("/pdf/") || path.startsWith("/products/batch/");
  const baseUrl = isPlatform ? platformBase : apiBase;
  const url = `${baseUrl}${path}`;

  const headers: Record<string, string> = {
    Authorization: `PrintApiKey ${apiKey}`,
    "Accept-Language": lang,
    "Content-Type": "application/json",
  };

  const fetchOptions: RequestInit = { method, headers };
  if (body && method !== "GET") {
    const bodyStr = JSON.stringify(body);
    console.log(`[PrintCom] Body: ${bodyStr.substring(0, 500)}`);
    fetchOptions.body = bodyStr;
  }

  console.log(`[PrintCom] ${method} ${url}`);
  // Only public catalogue data is cached; orders, PDFs, prices and shipping stay live.
  const cacheable = method === "GET" && /^\/(products|categories|catalog|accessories|shipping\/shippable-countries)(\/|\?|$)/.test(path);
  const cacheKey = cacheable ? `${lang}|${url}` : null;
  const r = await printcomFetch(cacheKey, url, fetchOptions, opts);
  const res = { status: r.status };
  const responseBody = r.body;
  console.log(`[PrintCom] ${res.status} (${responseBody.length} bytes)`);
  if (res.status >= 400) {
    console.log(`[PrintCom] Error response: ${responseBody.substring(0, 500)}`);
  }

  return new Response(responseBody, {
    status: res.status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function jsonError(msg: string, status = 400): Response {
  return new Response(JSON.stringify({ error: msg }), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/**
 * Returns an error Response when the caller may NOT touch this order,
 * or null when access is granted (owner, admin or internal service role).
 */
async function assertOrderAccess(req: Request, orderNumber: string): Promise<Response | null> {
  const auth = await requireUser(req);
  if (!auth.ok) return jsonError(auth.error!, auth.status!);
  if (auth.isServiceRole) return null;
  if (auth.userId && (await isAdminUser(auth.userId))) return null;

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data } = await admin
    .from("orders")
    .select("id")
    .eq("printcom_order_number", orderNumber)
    .eq("user_id", auth.userId!)
    .maybeSingle();

  if (!data) return jsonError("Order not found", 404);
  return null;
}



Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const action = url.searchParams.get("action");
    const lang = url.searchParams.get("lang") || "fr-FR";

    let body: unknown = null;
    if (req.method === "POST" || req.method === "PUT") {
      try { body = await req.json(); } catch { body = null; }
    }

    switch (action) {
      // ── Products ──
      case "list-products":
        return proxyRequest("GET", "/products", null, lang);

      case "get-product": {
        const sku = url.searchParams.get("sku");
        if (!sku) return jsonError("sku required");
        const view = url.searchParams.get("view") || "reseller";
        // Product sheets are always read live; the stored copy is only a 429/5xx fallback.
        return proxyRequest("GET", `/products/${sku}?view=${view}`, null, lang, { live: true });
      }

      case "get-price": {
        const sku = url.searchParams.get("sku");
        if (!sku) return jsonError("sku required");

        const rawBody = body as Record<string, any> | null;
        if (!rawBody) return jsonError("body required for get-price");

        const { urgency, ...options } = rawBody;
        // Ensure copies is a number
        if (options.copies !== undefined) {
          options.copies = Number(options.copies);
        }
        const priceBody = {
          sku,
          options,
          deliveryPromise: urgency === "express" ? 1 : 0,
        };

        const priced = await proxyRequest("POST", `/products/${sku}/price`, priceBody, lang);
        if (priced.status === 200) await recordObservedPrice(sku, options, priceBody.deliveryPromise, priced.clone());
        return priced;
      }

      case "batch-prices": {
        // Several configurations priced in one Print.com batch call (amounts in EUR HT).
        const items = (body as { items?: unknown })?.items;
        if (!Array.isArray(items) || items.length < 1 || items.length > MAX_PUBLIC_BATCH) {
          return jsonError(`items must contain 1-${MAX_PUBLIC_BATCH} configurations`);
        }
        const reqs: PriceRequest[] = [];
        for (const it of items as any[]) {
          if (!it || typeof it.sku !== "string" || !/^[a-z0-9._-]{1,120}$/i.test(it.sku)
            || !it.options || typeof it.options !== "object" || Array.isArray(it.options)) {
            return jsonError("invalid item");
          }
          const { urgency, ...options } = it.options as Record<string, unknown>;
          const clean: Record<string, string | number | boolean> = {};
          for (const [k, v] of Object.entries(options)) {
            if (!/^[a-z0-9_-]{1,80}$/i.test(k) || !["string", "number", "boolean"].includes(typeof v)) return jsonError("invalid option");
            clean[k] = v as string | number | boolean;
          }
          if (clean.copies !== undefined) clean.copies = Number(clean.copies);
          reqs.push({ sku: it.sku, options: clean, deliveryPromise: urgency === "express" ? 1 : 0 });
        }
        const results = await pricer(reqs);
        return new Response(JSON.stringify({
          results: results.map((r) => (r.supplierHT != null ? { totalPrice: r.supplierHT } : { error: r.error || "unavailable" })),
        }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }

      case "get-accessories": {
        const sku = url.searchParams.get("sku");
        if (!sku) return jsonError("sku required");
        return proxyRequest("GET", `/accessories/${sku}`, null, lang);
      }

      case "batch-specs":
        return proxyRequest("POST", "/products/batch/specs", body, lang);

      // ── Shipping ──
      case "shippable-countries":
        return proxyRequest("GET", "/shipping/shippable-countries", null, lang);

      case "shipping-possibilities":
        return proxyRequest("POST", "/shipping/shipping-possibilities", body, lang);

      case "combined-shipment":
        return proxyRequest("POST", "/shipping/combined-shipment", body, lang);

      // ── Orders (authenticated only) ──
      case "create-order": {
        const auth = await requireUser(req);
        if (!auth.ok) return jsonError(auth.error!, auth.status!);
        return proxyRequest("POST", "/orders", body, lang);
      }

      case "list-orders": {
        const auth = await requireAdmin(req);
        if (!auth.ok) return jsonError(auth.error!, auth.status!);
        return proxyRequest("GET", "/orders", null, lang);
      }

      case "get-order": {
        const orderNumber = url.searchParams.get("orderNumber");
        if (!orderNumber) return jsonError("orderNumber required");
        const owned = await assertOrderAccess(req, orderNumber);
        if (owned) return owned;
        return proxyRequest("GET", `/orders/${orderNumber}`, null, lang);
      }

      case "update-order": {
        const orderNumber = url.searchParams.get("orderNumber");
        if (!orderNumber) return jsonError("orderNumber required");
        const owned = await assertOrderAccess(req, orderNumber);
        if (owned) return owned;
        return proxyRequest("PUT", `/orders/${orderNumber}`, body, lang);
      }


      // ── PDF ──
      case "pdf-preflight":
        return proxyRequest("POST", "/pdf/preflight", body, lang);

      case "pdf-preview": {
        const file = url.searchParams.get("file");
        if (!file) return jsonError("file required");
        return proxyRequest("GET", `/pdf/preview/${file}`, null, lang);
      }

      case "pdf-links": {
        const platformUrl = url.searchParams.get("platformUrl");
        if (!platformUrl) return jsonError("platformUrl required");
        return proxyRequest("GET", `/pdf/links?url=${encodeURIComponent(platformUrl)}`, null, lang);
      }

      case "get-categories":
        return proxyRequest("GET", "/categories", null, lang);

      case "get-catalog":
        return proxyRequest("GET", "/catalog", null, lang);

      case "get-cms": {
        const cmsRes = await fetch("https://app.print.com/reseller/fr_cms.json");
        const cmsBody = await cmsRes.text();
        return new Response(cmsBody, {
          status: cmsRes.status,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      case "get-product-images": {
        const sku = url.searchParams.get("sku");
        if (!sku) return jsonError("sku required");
        return proxyRequest("GET", `/products/${sku}/images`, null, lang);
      }

      default:
        return jsonError(`Unknown action: ${action}.`);
    }
  } catch (error) {
    console.error("[PrintCom] Unhandled error:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return jsonError(message, 500);
  }
});
