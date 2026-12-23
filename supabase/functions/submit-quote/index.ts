// submit-quote – server-side validation and recording of quote requests.
// Every line is re-priced from live Print.com data: client prices are ignored.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://esm.sh/zod@3.23.8";
import { supplierQuantities, supplierSelection } from "../_shared/supplier-quantities.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { calculateShipping, quoteTotals } from "../_shared/shipping.ts";
import { ShippingAddressSchema } from "../_shared/shipping-schema.ts";
import { productUrlFor } from "../_shared/quote-origin.ts";
import { createPricer } from "../_shared/printcom-batch.ts";

const pricer = createPricer({
  request: async (u, i) => { const r = await fetch(u, i); return { status: r.status, body: await r.text() }; },
  env: (k) => Deno.env.get(k),
  now: () => Date.now(),
});

// Must match src/lib/pricing.ts
const MARGIN_COEFFICIENT = 1.8;
const DESIGN_FEE_BASE = 65;
const roundUp10 = (v: number) => Math.ceil(v * 10 - 1e-9) / 10;

function supplierPrice(r: any): number {
  if (!r) return 0;
  if (r.price?.totalPrice != null) return Number(r.price.totalPrice) || 0;
  if (r.totalPrice != null) return Number(r.totalPrice) || 0;
  if (r.prices?.salesPrice != null) return Number(r.prices.salesPrice) || 0;
  if (r.prices?.productPrice != null) return Number(r.prices.productPrice) || 0;
  if (r.prices?.normalPrice != null) return Number(r.prices.normalPrice) || 0;
  return 0;
}

const s = (max: number) => z.string().trim().max(max);
const Item = z.object({
  productName: s(300),
  productUrl: s(2000).optional(),
  sku: z.string().regex(/^[a-z0-9._-]{1,120}$/i),
  quantity: z.number().int().min(1).max(100),
  copies: z.number().int().min(1).max(10_000_000),
  configuration: z.record(z.union([z.string(), z.number()])),
  options: z.record(z.any()).optional(),
  includeDesignFee: z.boolean().optional(),
  fileUrl: s(500).nullable().optional(),
  fileName: s(300).nullable().optional(),
});
const Body = z.object({
  reference: z.string().regex(/^DEVIS-[A-F0-9]{8}$/),
  deliveryAddress: ShippingAddressSchema.optional(),
  shippingMethod: s(100).optional(),
  // Only the e-mail address is mandatory: J2L Print calls the customer back for the rest.
  name: s(200).optional(),
  company: s(200).nullable().optional(),
  email: z.string().trim().email().max(255),
  phone: s(50).nullable().optional(),
  address: s(300).nullable().optional(),
  postal_code: s(20).nullable().optional(),
  city: s(120).nullable().optional(),
  message: s(5000).nullable().optional(),
  items: z.array(Item).min(1).max(50),
});

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

async function printcom(method: string, path: string, body?: unknown) {
  const res = await fetch(`https://api.print.com${path}`, {
    method,
    headers: {
      Authorization: `PrintApiKey ${Deno.env.get("PRINTCOM_API_KEY")}`,
      "Accept-Language": "fr-FR",
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try { data = JSON.parse(text); } catch { /* non-JSON */ }
  return { ok: res.ok, data };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  let parsed;
  try { parsed = Body.safeParse(await req.json()); } catch { return json({ error: "Requête invalide" }, 400); }
  if (!parsed.success) return json({ error: "Données invalides", details: parsed.error.flatten().fieldErrors }, 400);
  const body = parsed.data;

  // 1. Live product sheets and supplier quantities for every line.
  const checked: Array<{ item: typeof body.items[number]; config: Record<string, string | number> }> = [];
  for (const item of body.items) {
    const product = await printcom("GET", `/products/${item.sku}?view=reseller`);
    if (!product.ok || !product.data) return json({ error: `Produit indisponible : « ${item.productName} ».` }, 422);
    const props = product.data.properties || product.data.configurableProperties || [];
    if (Number(item.configuration.copies) !== item.copies) return json({ error: "Quantité incohérente." }, 422);
    const { copies: _c, ...config } = item.configuration;
    const allowed = supplierQuantities(props.find((p: any) => p.slug === "copies"),
      supplierSelection(product.data, config), product.data.excludes);
    if (!allowed.includes(item.copies)) return json({ error: `Quantité indisponible pour « ${item.productName} ».` }, 422);
    checked.push({ item, config });
  }

  // 2. Live prices: one grouped Print.com call when several configurations are concerned.
  const prices = await pricer(checked.map(({ item, config }) => {
    const { urgency, ...options } = config as Record<string, string | number>;
    return { sku: item.sku, options: { ...options, copies: item.copies }, deliveryPromise: urgency === "express" ? 1 : 0 };
  }));

  const validated = [];
  for (let k = 0; k < checked.length; k++) {
    const { item, config } = checked[k];
    const supplier = prices[k]?.supplierHT ?? 0;
    if (!Number.isFinite(supplier) || supplier <= 0) {
      return json({ error: `Configuration indisponible chez le fournisseur pour « ${item.productName} ».` }, 422);
    }
    const unit = roundUp10(supplier * MARGIN_COEFFICIENT) + (item.includeDesignFee ? DESIGN_FEE_BASE : 0);
    validated.push({
      product_name: item.productName,
      sku: item.sku,
      quantity: item.quantity,
      product_url: productUrlFor(item.sku, item.productUrl),
      copies: item.copies,
      options: item.options ?? null,
      configuration: { ...config, copies: item.copies },
      supplier_price_ht: supplier,
      include_design_fee: !!item.includeDesignFee,
      unit_price: unit,
      line_total: Math.round(unit * item.quantity * 100) / 100,
      currency: "EUR",
      file_url: item.fileUrl ?? null,
      file_name: item.fileName ?? null,
    });
  }

  const productsTotal = Math.round(validated.reduce((t, i) => t + i.line_total, 0) * 100) / 100;
  // No delivery address in the request: the quote form asks for an e-mail only, so the
  // products alone are totalled and delivery is settled with the customer afterwards.
  const destination = body.deliveryAddress ?? null;
  const shipping = destination
    ? await calculateShipping(validated.map(i => ({ sku: i.sku, quantity: i.quantity, copies: i.copies, configuration: i.configuration })), destination, printcom, body.shippingMethod)
    : { status: "on_contact" as const, shippingHt: null, selectedMethod: null };
  const computed = quoteTotals(productsTotal, shipping.shippingHt, !destination ? "FR" : /^(97|98)/.test(destination.postalCode || "") ? "overseas" : destination.country);
  const totals = destination ? computed
    : { ...computed, estimatedTotalHt: computed.productsTotalHt, vatAmount: computed.productsVat, estimatedTotalTtc: computed.productsTtc };
  const backendUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!backendUrl || !serviceKey) return json({ error: "Enregistrement indisponible." }, 503);
  const admin = createClient(backendUrl, serviceKey);
  const { error } = await admin.from("quote_requests").insert({
    reference: body.reference,
    name: body.name || "",
    company: body.company ?? null,
    email: body.email,
    phone: body.phone ?? null,
    address: [destination?.houseNumber, destination?.street].filter(Boolean).join(" ") || body.address || null,
    postal_code: destination?.postalCode || body.postal_code || null,
    city: destination?.city || body.city || null,
    message: body.message ?? null,
    items: validated,
    products_total_ht: productsTotal,
    // Legacy nonnullable field uses 0 only as a deprecated storage sentinel;
    // customer-facing amounts use supplier_shipping_ht + shipping_status.
    shipping_amount_ht: shipping.shippingHt ?? 0,
    supplier_shipping_ht: shipping.shippingHt,
    shipping_status: shipping.status,
    shipping_method: shipping.selectedMethod,
    delivery_address: destination,
    shipping_cost: shipping.shippingHt,
    estimated_total_ht: totals.estimatedTotalHt,
    estimated_total: totals.estimatedTotalHt,
    vat_rate: totals.vatRate,
    vat_amount: totals.vatAmount,
    estimated_total_ttc: totals.estimatedTotalTtc,
    currency: "EUR",
  });
  if (error) {
    console.error("[submit-quote] insert failed", error.message);
    return json({ error: "Enregistrement du devis impossible." }, 500);
  }
  return json({ reference: body.reference, items: validated, ...totals, shippingStatus: shipping.status, shippingMethod: shipping.selectedMethod });
});
