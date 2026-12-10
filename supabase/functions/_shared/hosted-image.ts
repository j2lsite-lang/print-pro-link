// Keep in sync with src/lib/hosted-image.ts.
const PRINTCOM_CDN = /^(?:https?:)?\/\/images\.ctfassets\.net\/ez9mp376cw6o\/([A-Za-z0-9]+\/[A-Za-z0-9]+\/[^?#]+)(\?[^#]*)?$/;

export function hostedImage(url: string | null | undefined): string | null {
  if (!url) return url ?? null;
  const base = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
  const m = PRINTCOM_CDN.exec(url.trim());
  if (!m || !base) return url;
  return `${base}/functions/v1/product-image/${m[1]}${m[2] ?? ""}`;
}
