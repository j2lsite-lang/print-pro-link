// Progressive Merchant feed supply: prices a few reference configurations per run
// through printcom-proxy get-price (single price, 429-protected, recorded only when
// Print.com priced the exact configuration). Hard limit: one run per 20 h.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import refs from "./refs.json" with { type: "json" };

const PER_RUN = 40; // ~895 references every ~22 days: margin before the 30-day expiry
const MIN_GAP_MS = 20 * 3600_000;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const url = Deno.env.get("SUPABASE_URL")!, key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const h = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  const last = await (await fetch(`${url}/rest/v1/merchant_refresh_runs?select=started_at&order=started_at.desc&limit=1`, { headers: h })).json();
  if (last?.[0] && Date.now() - Date.parse(last[0].started_at) < MIN_GAP_MS) return json({ skipped: "recent run" }, 429);
  const run = await (await fetch(`${url}/rest/v1/merchant_refresh_runs`, { method: "POST", headers: { ...h, Prefer: "return=representation" }, body: "{}" })).json();

  // Never-attempted SKUs first, then oldest attempt: failures go to the back of the
  // queue instead of blocking renewals; successes renew before the 30-day expiry.
  const att: { sku: string; attempted_at: string }[] = await (await fetch(`${url}/rest/v1/merchant_refresh_attempts?select=sku,attempted_at`, { headers: h })).json();
  const seen = new Map<string, number>();
  for (const o of att || []) seen.set(o.sku, Date.parse(o.attempted_at));
  const all = refs as Record<string, { options: Record<string, string>; copies: number }>;
  const queue = Object.keys(all).sort((a, b) => (seen.get(a) || 0) - (seen.get(b) || 0)).slice(0, PER_RUN);

  let priced = 0;
  for (const sku of queue) {
    const r = await fetch(`${url}/functions/v1/printcom-proxy?action=get-price&sku=${encodeURIComponent(sku)}`, {
      method: "POST", headers: h, body: JSON.stringify({ ...all[sku].options, copies: all[sku].copies, urgency: "standard" }),
    });
    await r.body?.cancel();
    if (r.status === 429) break; // respect Print.com throttling: not marked, retried first next run
    await fetch(`${url}/rest/v1/merchant_refresh_attempts`, {
      method: "POST", headers: { ...h, Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({ sku, attempted_at: new Date().toISOString(), status: r.status }),
    });
    if (r.ok) priced++;
  }
  await fetch(`${url}/rest/v1/merchant_refresh_runs?id=eq.${run?.[0]?.id}`, { method: "PATCH", headers: h, body: JSON.stringify({ priced }) });
  return json({ priced, tried: queue.length });
});
