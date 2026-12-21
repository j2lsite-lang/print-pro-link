// Product photos are served from our own storage through the product-image
// function; browsers never load them directly from Print.com's CDN.
// Keep in sync with supabase/functions/_shared/hosted-image.ts.
const PRINTCOM_CDN = /^(?:https?:)?\/\/images\.ctfassets\.net\/ez9mp376cw6o\/([A-Za-z0-9]+\/[A-Za-z0-9]+\/[^?#]+)(\?[^#]*)?$/;

export function toHostedImageUrl(url: string, backendUrl: string): string;
export function toHostedImageUrl(url: string | null | undefined, backendUrl: string): string | null | undefined;
export function toHostedImageUrl(url: string | null | undefined, backendUrl: string) {
  if (!url || !backendUrl) return url;
  const m = PRINTCOM_CDN.exec(url.trim());
  if (!m) return url;
  return `${backendUrl.replace(/\/$/, "")}/functions/v1/product-image/${m[1]}${m[2] ?? ""}`;
}

/** Same mapping with the app's backend URL (browser code). */
export function hostedImage(url: string): string;
export function hostedImage(url: string | null | undefined): string | null | undefined;
export function hostedImage(url: string | null | undefined) {
  return toHostedImageUrl(url, import.meta.env?.VITE_SUPABASE_URL ?? "");
}

/**
 * Lightweight variant of a hosted product photo (WebP, limited width) for
 * cards and galleries. URLs that already carry sizing parameters, and images
 * that are not product photos, are returned unchanged.
 */
export function sizedImage(url: string, width?: number): string;
export function sizedImage(url: string | null | undefined, width?: number): string | null | undefined;
export function sizedImage(url: string | null | undefined, width = 480) {
  const hosted = hostedImage(url);
  if (!hosted || !hosted.includes("/functions/v1/product-image/") || hosted.includes("?")) return hosted;
  return `${hosted}?fm=webp&q=70&w=${width}`;
}
