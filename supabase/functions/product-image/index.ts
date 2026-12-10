// product-image – serves Print.com product photos from our own storage.
// First request copies the photo once (deduplicated by content hash); every
// later request is served from the private "product-images" bucket.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const ORIGIN = "https://images.ctfassets.net/ez9mp376cw6o/";
const PATH_RE = /^[A-Za-z0-9]{1,64}\/[A-Za-z0-9]{1,64}\/[A-Za-z0-9._%()~!*'+-]{1,240}$/;
const PARAMS: Record<string, RegExp> = {
  w: /^\d{1,4}$/, h: /^\d{1,4}$/, q: /^\d{1,3}$/,
  fm: /^(webp|jpg|png|avif)$/, fit: /^(fill|pad|scale|crop|thumb)$/, f: /^[a-z_]{1,20}$/,
};
const MAX_BYTES = 15 * 1024 * 1024;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/gif": "gif", "image/svg+xml": "svg" };
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const text = (msg: string, status: number) => new Response(msg, { status, headers: corsHeaders });
const image = (body: ArrayBuffer | Blob, type: string) => new Response(body, {
  headers: { ...corsHeaders, "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable" },
});

async function sha256(buf: ArrayBuffer) {
  const d = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "HEAD") return text("Method not allowed", 405);

  const url = new URL(req.url);
  const i = url.pathname.indexOf("/product-image/");
  const path = i >= 0 ? url.pathname.slice(i + "/product-image/".length) : "";
  if (!PATH_RE.test(path) || path.includes("..")) return text("Invalid image path", 400);
  const params = [...url.searchParams.entries()];
  if (params.some(([k, v]) => !PARAMS[k] || !PARAMS[k].test(v))) return text("Invalid image parameters", 400);
  params.sort(([a], [b]) => a.localeCompare(b));
  const qs = new URLSearchParams(params).toString();
  const key = qs ? `${path}?${qs}` : path;

  // 1. Already hosted.
  const { data: row } = await db.from("product_image_mirror")
    .select("storage_path, content_type").eq("source_key", key).maybeSingle();
  if (row) {
    const { data: file } = await db.storage.from("product-images").download(row.storage_path);
    if (file) return image(file, row.content_type);
  }

  // 2. First request: copy it once from the supplier CDN.
  try {
    const res = await fetch(ORIGIN + key, { signal: AbortSignal.timeout(15000) });
    const type = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!res.ok || !EXT[type]) { await res.body?.cancel(); return text("Image unavailable", res.status === 404 ? 404 : 502); }
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > MAX_BYTES) return text("Image unavailable", 502);
    const storagePath = `${await sha256(buf)}.${EXT[type]}`;
    // Identical photos share one stored file ("already exists" is expected).
    await db.storage.from("product-images").upload(storagePath, buf, { contentType: type, upsert: false });
    await db.from("product_image_mirror").upsert(
      { source_key: key, storage_path: storagePath, content_type: type, byte_size: buf.byteLength },
      { onConflict: "source_key", ignoreDuplicates: true },
    );
    return image(buf, type);
  } catch (e) {
    console.error("[product-image]", key, e instanceof Error ? e.message : e);
    return text("Image unavailable", 502);
  }
});
