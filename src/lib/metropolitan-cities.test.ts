// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { loadGeo, REMOVED_GEO_PATHS, CITY_SLUG_REDIRECTS } from "../../scripts/seo/geo-data";
import { buildGeographicPages } from "../../scripts/seo/build-pages";
import { injectIntoShell } from "../seo/render";
import worker from "../../public/cloudflare-worker-j2lprint.js";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const pages = read("src/seo/generated/pages.json");
const raw = read("src/seo/data/geography-national.json");
const geo = loadGeo();
const mainland = raw.cities.filter((c: any) => !c.departmentCode.startsWith("97"));
const sitemap = readdirSync("public/sitemaps").map(f => readFileSync(`public/sitemaps/${f}`, "utf8")).join("\n");
const sitemapPaths = new Set([...sitemap.matchAll(/<loc>https:\/\/j2lprint.fr([^<]+)<\/loc>/g)].map(m => m[1]));
const shell = '<html><head><title>Test</title></head><body><div id="root"></div></body></html>';
afterEach(() => vi.unstubAllGlobals());

it("conserve chaque ville métropolitaine, avec un seul chemin canonique pour les doublons", () => {
  const slugs = new Set(geo.cities.map(c => c.slug));
  for (const city of mainland) {
    const canonical = CITY_SLUG_REDIRECTS[city.slug] || city.slug;
    expect(slugs.has(canonical), city.slug).toBe(true);
    expect(REMOVED_GEO_PATHS, city.slug).not.toContain(`/ville/${city.slug}`);
    expect(REMOVED_GEO_PATHS, city.slug).not.toContain(`/imprimerie/${city.slug}`);
    expect(pages[`/ville/${canonical}`]?.noindex, city.slug).not.toBe(true);
    expect(sitemapPaths.has(`/ville/${canonical}`), city.slug).toBe(true);
  }
});

it("relie toutes les villes depuis l’annuaire, leur département et leur région, y compris les Vosges", () => {
  const links = (path: string) => pages[path].internalLinks.flatMap((g: any) => g.links.map((l: any) => l.path));
  for (const city of geo.cities) {
    const path = `/ville/${city.slug}`;
    expect(links("/imprimerie"), path).toContain(path);
    expect(links(`/departement/${city.departmentSlug}`), path).toContain(path);
    expect(links(`/region/${city.regionSlug}`), path).toContain(path);
  }
  expect(geo.cities.filter(c => c.departmentCode === "88")).toHaveLength(40);
});

it("génère les pages géographiques sans requête et conserve leurs balises SEO dans le HTML", () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  const generated = buildGeographicPages();
  for (const city of geo.cities) {
    const path = `/ville/${city.slug}`;
    expect(generated.some(p => p.path === path), path).toBe(true);
    const html = injectIntoShell(shell, pages[path]);
    expect(html.match(/<h1\b/g), path).toHaveLength(1);
    expect(html.match(/rel="canonical"/g), path).toHaveLength(1);
    expect(html, path).toContain(`https://j2lprint.fr${path}`);
    expect(html, path).toContain('"@type":"Service"');
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

it("conserve les vingt pages locales de chaque ville dans les fichiers, liens et sitemaps", () => {
  for (const city of geo.cities) {
    const local = read(`public/seo-local/ville/${city.slug}.json`);
    expect(Object.keys(local), city.slug).toHaveLength(20);
    for (const [path, page] of Object.entries(local) as [string, any][]) {
      expect(page.noindex, path).not.toBe(true);
      expect(sitemapPaths.has(path), path).toBe(true);
      expect(page.internalLinks.some((g: any) => g.links.some((l: any) => l.path === `/ville/${city.slug}`)), path).toBe(true);
    }
  }
});

it("le Worker sert les villes et leurs pages locales, et redirige les anciennes adresses vers ces villes", async () => {
  vi.stubGlobal("caches", { default: { match: vi.fn(), put: vi.fn().mockResolvedValue(undefined) } });
  vi.stubGlobal("fetch", vi.fn(async (request: Request) => {
    const path = new URL(request.url).pathname.replace(/\/index.html$/, "");
    const page = pages[path] || read(`public/seo-local/ville/${path.split('/')[2]}.json`)[path];
    return new Response(injectIntoShell(shell, page), { headers: { "Content-Type": "text/html" } });
  }));
  const handle = (path: string) => worker.fetch(new Request(`https://j2lprint.fr${path}`), {}, { waitUntil: () => {} });
  for (const city of mainland) {
    const slug = CITY_SLUG_REDIRECTS[city.slug] || city.slug;
    const response = await handle(`/imprimerie/${city.slug}`);
    expect(response.status, city.slug).toBe(301);
    expect(response.headers.get("Location"), city.slug).toBe(`https://j2lprint.fr/ville/${slug}`);
    expect((await handle(`/ville/${slug}`)).status, slug).toBe(200);
    expect((await handle(`/ville/${slug}/flyers`)).status, slug).toBe(200);
  }
});