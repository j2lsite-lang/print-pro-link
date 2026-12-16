import { productOffer } from "../../src/seo/schema";
// Single SEO build step (predev/prebuild):
//  1. buildAllPages() — the one source of truth
//  2. writes src/seo/generated/pages.json (imported by the React routes
//     so the runtime render is byte-for-byte the prerendered content)
//  3. writes the multi-file sitemap containing ONLY these live pages
//     (no old URLs, no products yet, no noindex pages).
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "fs";
import { resolve } from "path";
import { applyCommercialTitles, applyKeywordCopy } from "../../src/seo/content/commercial-titles";
import { buildAllPages, buildProductPages, buildThemePages } from "./build-pages";
import { buildLocalPages, LOCAL_OFFERS } from "./build-local";
import { rmSync } from "fs";
import { applyPriorityLinks } from "./priority-links";
import { applyGscOptimizations } from "./gsc-optimize";
import { loadGeo, CITY_SLUG_REDIRECTS, REMOVED_GEO_PATHS } from "./geo-data";
import type { SeoPage } from "../../src/seo/types";
import { catalogAliases } from "./catalog-aliases";
import { priceConfigKey } from "../../supabase/functions/_shared/price-config-key";
import { resaleFromSupplierHT } from "../../src/lib/pricing";

const BASE_URL = "https://j2lprint.fr";

// Service pages that already exist as real, published React routes.
const SERVICE_PATHS = [
  "/impression-numerique",
  "/grand-format",
  "/supports-publicitaires",
  "/personnalisation",
];

interface Entry { path: string; priority: string; changefreq: string; lastmod?: string }

// <lastmod> only from a real, page-specific modification date — never the build date.
const fileLastmod = new Map<string, string>();

function urlset(entries: Entry[], file?: string): string {
  const real = entries.map((e) => e.lastmod).filter(Boolean) as string[];
  if (file && real.length) fileLastmod.set(file, real.sort().at(-1)!);
  const urls = entries.map((e) => [
    "  <url>",
    `    <loc>${BASE_URL}${e.path}</loc>`,
    ...(e.lastmod ? [`    <lastmod>${e.lastmod}</lastmod>`] : []),
    `    <changefreq>${e.changefreq}</changefreq>`,
    `    <priority>${e.priority}</priority>`,
    "  </url>",
  ].join("\n")).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

function index(files: string[]): string {
  const items = files.map((f) => [
    "  <sitemap>",
    `    <loc>${BASE_URL}/sitemaps/${f}</loc>`,
    ...(fileLastmod.has(f) ? [`    <lastmod>${fileLastmod.get(f)}</lastmod>`] : []),
    "  </sitemap>",
  ].join("\n")).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</sitemapindex>\n`;
}

function group(pages: SeoPage[]) {
  const indexable = pages.filter((p) => !p.noindex);
  const is = (p: SeoPage, pred: (seg: string[]) => boolean) => pred(p.path.split("/").filter(Boolean));
  return {
    static: indexable.filter((p) => p.path === "/" || p.path === "/catalogue" || p.path === "/imprimerie").map((p) => p.path)
      .concat(SERVICE_PATHS),
    categories: indexable.filter((p) => is(p, (s) => s[0] === "categorie" && s.length === 2)).map((p) => p.path),
    subcategories: indexable.filter((p) => is(p, (s) => s[0] === "categorie" && s.length === 3)).map((p) => p.path),
    cities: indexable.filter((p) => is(p, (s) => s[0] === "ville")).map((p) => p.path),
    departments: indexable.filter((p) => is(p, (s) => s[0] === "departement")).map((p) => p.path),
    regions: indexable.filter((p) => is(p, (s) => s[0] === "region")).map((p) => p.path),
  };
}

/** Regenerate the geographic arrays + the product slug list in the Cloudflare
 *  worker so its SEO-managed set matches EXACTLY the prerendered pages (no
 *  product served via the SPA fallback). Leaves all worker logic untouched —
 *  only the data lines are replaced. */
function syncWorker(productSlugs: string[], themeSlugs: string[], localOffers: string[] = [], pages: Record<string, SeoPage> = {}) {
  const wp = resolve("public/cloudflare-worker-j2lprint.js");
  if (!existsSync(wp)) return;
  const geo = loadGeo();
  const arr = (xs: string[]) => `[${xs.slice().sort().map((s) => `"${s}"`).join(",")}]`;
  const cities = arr(geo.cities.map((c) => c.slug));
  const departments = arr(geo.departments.map((d) => d.slug));
  const regions = arr(geo.regions.map((r) => r.slug));
  const products = arr(productSlugs);
  const themes = arr(themeSlugs);
  let src = readFileSync(wp, "utf8");
  const cityRedirects = JSON.stringify(CITY_SLUG_REDIRECTS, null, 2);
  src = src
    .replace(/const CATALOG_CATEGORY_PATHS\s*=\s*\{[\s\S]*?\};/, `const CATALOG_CATEGORY_PATHS = ${JSON.stringify(Object.fromEntries(Object.values(catalogAliases(pages)).filter((p) => p.canonicalPath).map((p) => [p.path, p.canonicalPath])))};`)
    .replace(/const CITIES\s*=\s*\[[\s\S]*?\];/, `const CITIES = ${cities};`)
    .replace(/const DEPARTMENTS\s*=\s*\[[\s\S]*?\];/, `const DEPARTMENTS = ${departments};`)
    .replace(/const REGIONS\s*=\s*\[[\s\S]*?\];/, `const REGIONS = ${regions};`)
    .replace(/const THEMES\s*=\s*\[[\s\S]*?\];/, `const THEMES = ${themes};`)
    .replace(/const PRODUCTS\s*=\s*\[[\s\S]*?\];/, `const PRODUCTS = ${products};`)
    .replace(/const LOCAL_OFFERS\s*=\s*\[[\s\S]*?\];/, `const LOCAL_OFFERS = ${arr(localOffers)};`)
    .replace(
      /const CITY_SLUG_REDIRECTS\s*=\s*\{[\s\S]*?\};/,
      `const CITY_SLUG_REDIRECTS = ${cityRedirects};`,
    )
    .replace(
      /const REMOVED_GEO_PATHS\s*=\s*\[[\s\S]*?\];/,
      `const REMOVED_GEO_PATHS = ${JSON.stringify(REMOVED_GEO_PATHS)};`,
    );
  writeFileSync(wp, src);

  console.log(
    `Worker synced: cities=${geo.cities.length} departments=${geo.departments.length} regions=${geo.regions.length} themes=${themeSlugs.length} products=${productSlugs.length} removedGeo=${REMOVED_GEO_PATHS.length}`,
  );
}


/** Strip the build-only `keywords` field (never rendered) so the generated
 *  JSON stays compact. Visible keyword chips live in `visual.keywords`. */
function slim(p: SeoPage): SeoPage {
  const { keywords, ...rest } = p as SeoPage & { keywords?: string[] };
  return rest as SeoPage;
}

async function loadMerchantObservations() {
  const observed = new Map<string, { o: Record<string, string>; c: number; s: number }[]>();
  try {
    const envFile = existsSync(resolve(".env")) ? readFileSync(resolve(".env"), "utf8") : "";
    const envVal = (k: string) => process.env[k] || envFile.match(new RegExp(`^${k}="?([^"\\n]+)`, "m"))?.[1];
    const url = envVal("VITE_SUPABASE_URL"), anon = envVal("VITE_SUPABASE_PUBLISHABLE_KEY");
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const r = await fetch(`${url}/rest/v1/merchant_price_observations?select=sku,config_key,supplier_ht&observed_at=gte.${since}`, { headers: { apikey: String(anon), Authorization: `Bearer ${anon}` } });
    for (const o of r.ok ? await r.json() : []) {
      const k = JSON.parse(o.config_key);
      if (Number(k.d) !== 0) continue;
      observed.set(o.sku, [...(observed.get(o.sku) || []), { o: k.o, c: Number(k.c), s: Number(o.supplier_ht) }]);
    }
  } catch { /* no observation: every offer excluded rather than guessed */ }
  return observed;
}

/** Real observed supplier HT for the EXACT reference configuration, or undefined. */
function observedSupplier(observed: Awaited<ReturnType<typeof loadMerchantObservations>>, sku: string) {
  const cfgPath = resolve(`public/price-configs/${sku}.json`);
  const cfg = sku && existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, "utf8")) : null;
  const ref = cfg?.options ? JSON.parse(priceConfigKey(cfg.options, cfg.copies, 0)).o : null;
  const obs = ref ? (observed.get(sku) || []).find((x) => x.c === Number(cfg.copies) && Object.entries(ref).every(([k, v]) => x.o[k] === v)) : undefined;
  return obs && obs.s > 0 ? obs.s : undefined;
}

async function main() {
  // Build product sheets first from the existing local attribute cache, then
  // reuse their factual copy in category cards. No price or extra API request.
  const productPages = await buildProductPages();
  // Keyword copy is applied to the source pages so the prerendered HTML and the
  // visible fiche (product-meta.json) receive exactly the same sentence.
  applyKeywordCopy(Object.fromEntries(productPages.map((p) => [p.path, p])));
  const productsByPath: Record<string, SeoPage> = {};
  for (const p of productPages) productsByPath[p.path] = slim(p);
  const pages = await buildAllPages(productsByPath);

  // 1. pages.json for the runtime React routes
  const genDir = resolve("src/seo/generated");
  mkdirSync(genDir, { recursive: true });
  const byPath: Record<string, SeoPage> = {};
  for (const p of pages) byPath[p.path] = slim(p);
  writeFileSync(resolve(genDir, "pages.json"), JSON.stringify(byPath, null, 0));

  // 1b. product pages — prerendered separately (products.json) so the runtime
  //     React bundle is NOT bloated with ~940 entries. Only the build-time
  //     prerenderer reads this file. Never affects prices/API/configurator.
  applyCommercialTitles(productsByPath);
  // Structured-data offers use the same observed real price as the Merchant feed.
  const observed = await loadMerchantObservations();
  for (const p of productPages) {
    const lds = (Array.isArray((p as any).jsonLd) ? (p as any).jsonLd : [(p as any).jsonLd]).filter(Boolean);
    const ld = lds.find((x: any) => x["@type"] === "Product");
    const s = ld ? observedSupplier(observed, ld.sku) : undefined;
    if (s) ld.offers = productOffer(resaleFromSupplierHT(s), ld.offers?.url || ld.url);
  }
  writeFileSync(resolve(genDir, "products.json"), JSON.stringify(productsByPath, null, 0));
  const gsc = applyGscOptimizations(byPath);
  console.log(`GSC optimisations: ${gsc.touched.length} pages, ${gsc.links} liens`);
  const pl = applyPriorityLinks(byPath, productsByPath);
  console.log(`Priority links: ${pl.added} added on ${pl.sources.length} pages: ${pl.sources.join(", ")}`);
  applyCommercialTitles(byPath);
  applyKeywordCopy(byPath);
  writeFileSync(resolve(genDir, "pages.json"), JSON.stringify(byPath, null, 0));
  const productSlugs = productPages.map((p) => p.path.replace(/^\/products\//, ""));

  // 1b-ter. product-meta.json — sku → displayed name + image, read by the
  //         runtime fiche produit so the visitor sees EXACTLY the name that is
  //         prerendered for Googlebot. Never affects SKUs, prices, the
  //         configurator, the cart or product URLs.
  const productMeta: Record<string, { name: string; image?: string; intro?: string; usage?: string }> = {};
  for (const p of productPages) {
    const sku = p.path.replace(/^\/products\//, "");
    // intro + « à quoi sert » sont exportés pour que le visiteur lise EXACTEMENT
    // le texte prérendu pour Googlebot (parité stricte).
    const intro = (p.intro || [])[0];
    const usage = (p.sections || []).find((s) => /À quoi sert/i.test(s.heading || ""))?.paragraphs?.[0];
    productMeta[sku] = {
      name: (p.h1 || "").trim(),
      ...(p.ogImage ? { image: p.ogImage } : {}),
      ...(intro ? { intro } : {}),
      ...(usage ? { usage } : {}),
    };
  }
  writeFileSync(resolve(genDir, "product-meta.json"), JSON.stringify(productMeta, null, 0));

  // 1b-bis. related-products.json — a SMALL sku→complementary-links map consumed
  //         by the runtime fiche-produit (ProductSEOContent) so the visible
  //         "Produits complémentaires" block matches the prerendered HTML and
  //         only links to existing product pages (no 404).
  const relatedBySku: Record<string, { label: string; path: string }[]> = {};
  for (const p of productPages) {
    const sku = p.path.replace(/^\/products\//, "");
    const grp = (p.internalLinks || []).find((g) => g.heading === "Produits complémentaires");
    if (grp && grp.links.length) relatedBySku[sku] = grp.links.map((l) => ({ label: l.label, path: l.path }));
  }
  writeFileSync(resolve(genDir, "related-products.json"), JSON.stringify(relatedBySku, null, 0));

  // 1c. theme pages — /themes + /themes/:slug, prerendered separately
  //     (themes.json) for the same reason as products. Never affects the
  //     runtime /themes routes, prices, API, configurator or mappings.
  const productLabels: Record<string, string> = {};
  for (const p of productPages) {
    productLabels[p.path.replace(/^\/products\//, "")] = (p.h1 || "").trim();
  }
  const themePages = await buildThemePages(productLabels);

  const themesByPath: Record<string, SeoPage> = {};
  for (const p of themePages) themesByPath[p.path] = slim(p);
  writeFileSync(resolve(genDir, "themes.json"), JSON.stringify(themesByPath, null, 0));
  const themeSlugs = themePages
    .map((p) => p.path.replace(/^\/themes\//, ""))
    .filter((s) => s && s !== "/themes" && !s.startsWith("/"));

  // 1d. local pages (lieu × univers/produit phare) — one JSON per territory in
  //     public/seo-local (fetched at runtime, read by the prerenderer).
  const localPages = buildLocalPages(byPath, productsByPath);
  const localDir = resolve("public/seo-local");
  rmSync(localDir, { recursive: true, force: true });
  const byPlace: Record<string, Record<string, SeoPage>> = {};
  for (const p of localPages) {
    const [, scope, slug] = p.path.split("/");
    (byPlace[`${scope}/${slug}`] ||= {})[p.path] = p;
  }
  for (const [key, map] of Object.entries(byPlace)) {
    const f = resolve(localDir, `${key}.json`);
    mkdirSync(resolve(f, ".."), { recursive: true });
    writeFileSync(f, JSON.stringify(map));
  }
  const localOfferSlugs = [...new Set(localPages.map((p) => p.path.split("/")[3]))];

  // 2. sitemaps — only these live, indexable pages
  const dir = resolve("public/sitemaps");
  mkdirSync(dir, { recursive: true });
  const g = group(pages);
  const files: string[] = [];
  // Real per-page modification dates when the source provides one
  // (product `updatedAt`); otherwise <lastmod> is omitted.
  const lastmodByPath = new Map<string, string>();
  for (const p of [...pages, ...productPages, ...themePages]) {
    if (p.lastmod) lastmodByPath.set(p.path, p.lastmod);
  }
  const write = (name: string, paths: string[], priority: string, freq: string) => {
    if (!paths.length) return;
    writeFileSync(
      resolve(dir, name),
      urlset(paths.map((path) => ({ path, priority, changefreq: freq, lastmod: lastmodByPath.get(path) })), name),
    );
    files.push(name);
  };
  write("static.xml", g.static, "0.9", "weekly");
  write("categories.xml", g.categories, "0.8", "weekly");
  write("subcategories.xml", g.subcategories, "0.7", "weekly");
  write("themes.xml", themePages.map((p) => p.path), "0.6", "weekly");
  write("products.xml", productPages.map((p) => p.path), "0.7", "weekly");
  write("cities.xml", g.cities, "0.6", "monthly");
  write("departments.xml", g.departments, "0.5", "monthly");
  write("regions.xml", g.regions, "0.6", "monthly");
  const byScope = (sc: string) => localPages.filter((p) => p.path.startsWith(`/${sc}/`)).map((p) => p.path);
  const cityLocal = byScope("ville");
  const CHUNK = 5000;
  for (let i = 0; i < cityLocal.length; i += CHUNK) write(`local-villes-${i / CHUNK + 1}.xml`, cityLocal.slice(i, i + CHUNK), "0.5", "monthly");
  // Départements/régions × produit : toutes les pages restent soumises ; celles
  // déjà bien classées dans Search Console (position ≤ 20) sont prioritaires.
  const gscLocal = JSON.parse(readFileSync(resolve("scripts/seo/data/gsc-local-performance.json"), "utf8")).pages as Record<string, { i: number; pos: number }>;
  const writeTiered = (name: string, paths: string[]) => {
    if (!paths.length) return;
    writeFileSync(resolve(dir, name), urlset(paths.map((path) => ({ path, priority: (gscLocal[path]?.pos ?? 99) <= 20 ? "0.7" : "0.5", changefreq: "monthly", lastmod: lastmodByPath.get(path) })), name));
    files.push(name);
  };
  writeTiered("local-departements.xml", byScope("departement"));
  writeTiered("local-regions.xml", byScope("region"));
  writeFileSync(resolve("public/sitemap.xml"), index(files));

  // 2b. Google Merchant Center feed — built from the SAME Product/Offer JSON-LD
  //     as the product pages (price = displayed price). Products without a real
  //     price are excluded (never 0 €, never invented).
  const esc = (s: string) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  //     Merchant price = real Print.com price observed (last 30 days) for the
  //     EXACT reference configuration; offers without one are excluded.
  const items: string[] = [];
  for (const p of productPages) {
    const lds = (Array.isArray((p as any).jsonLd) ? (p as any).jsonLd : [(p as any).jsonLd]).filter(Boolean);
    const ld = lds.find((x: any) => x["@type"] === "Product");
    const sup = ld ? observedSupplier(observed, ld.sku) : undefined;
    // Same TTC amount as the page's structured data (productOffer).
    const price = sup ? Number(productOffer(resaleFromSupplierHT(sup), "").price) : 0;
    if (!ld || !price || price <= 0 || !ld.image) continue;
    const type = (p.breadcrumb || []).slice(2, -1).map((b) => b.name).join(" > ");
    items.push([
      "    <item>",
      `      <g:id>${esc(ld.sku)}</g:id>`,
      `      <g:title>${esc(String(ld.name).slice(0, 150))}</g:title>`,
      `      <g:description>${esc(String(ld.description || p.description).slice(0, 5000))}</g:description>`,
      `      <g:link>${esc(ld.url)}</g:link>`,
      `      <g:image_link>${esc(ld.image)}</g:image_link>`,
      `      <g:price>${Number(price).toFixed(2)} EUR</g:price>`,
      `      <g:availability>in_stock</g:availability>`,
      `      <g:condition>new</g:condition>`,
      `      <g:brand>J2L Print</g:brand>`,
      `      <g:mpn>${esc(ld.sku)}</g:mpn>`,
      `      <g:identifier_exists>no</g:identifier_exists>`,
      ld.color ? `      <g:color>${esc(ld.color)}</g:color>` : "",
      type ? `      <g:product_type>${esc(type)}</g:product_type>` : "",
      "    </item>",
    ].filter(Boolean).join("\n"));
  }
  writeFileSync(
    resolve("public/google-merchant.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n  <channel>\n    <title>J2L Print</title>\n    <link>${BASE_URL}</link>\n    <description>Catalogue J2L Print — impression en ligne</description>\n${items.join("\n")}\n  </channel>\n</rss>\n`,
  );
  console.log(`Merchant feed: ${items.length} products`);

  // 3. keep the Cloudflare worker geographic + product + theme arrays in sync
  syncWorker(productSlugs, themeSlugs, localOfferSlugs, byPath);
  console.log(`Local pages: ${localPages.length} (offers=${localOfferSlugs.length})`);

  console.log(`SEO build: ${pages.length} pages + ${productPages.length} products + ${themePages.length} themes`);
  console.log(`Sitemaps: static=${g.static.length} categories=${g.categories.length} subcategories=${g.subcategories.length} themes=${themePages.length} products=${productPages.length} cities=${g.cities.length} departments=${g.departments.length} regions=${g.regions.length}`);
}

main();
