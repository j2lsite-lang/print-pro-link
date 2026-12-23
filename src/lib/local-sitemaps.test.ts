import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "fs";
import { isExcludedSku } from "@/config/excluded-products";
import { THEME_REDIRECTS } from "@/config/theme-redirects";

const locs = (f: string) => [...readFileSync(`public/sitemaps/${f}`, "utf8").matchAll(/<loc>https:\/\/j2lprint\.fr([^<]+)<\/loc>/g)].map((m) => m[1]);
const localPaths = (scope: string) => readdirSync(`public/seo-local/${scope}`).flatMap((f) => Object.keys(JSON.parse(readFileSync(`public/seo-local/${scope}/${f}`, "utf8"))));

describe("sitemap produits", () => {
  it("ne soumet que les fiches réellement générées, jamais un produit exclu ou supprimé", () => {
    const pages = Object.keys(JSON.parse(readFileSync("src/seo/generated/products.json", "utf8")));
    expect(new Set(locs("products.xml"))).toEqual(new Set(pages));
    expect(locs("products.xml")).not.toContain("/products/magnetic-gift-boxes-digital");
    expect(isExcludedSku("magnetic-gift-boxes-digital")).toBe(true);
  });
});

describe("thèmes retirés", () => {
  it("ne laisse ni page, ni lien, ni URL de sitemap pour les thèmes redirigés", () => {
    const pages = JSON.parse(readFileSync("src/seo/generated/themes.json", "utf8"));
    const index = pages["/themes"];
    const indexText = JSON.stringify(index);
    for (const [slug, target] of Object.entries(THEME_REDIRECTS)) {
      expect(pages[`/themes/${slug}`]).toBeUndefined();
      expect(locs("themes.xml")).not.toContain(`/themes/${slug}`);
      expect(indexText).not.toContain(`/themes/${slug}`);
      expect(pages[target]).toBeDefined();
    }
  });
});

describe("pages locales", () => {
  it("les sitemaps départements et régions soumettent toutes les pages locales, sans retrait", () => {
    expect(new Set(locs("local-departements.xml"))).toEqual(new Set(localPaths("departement")));
    expect(new Set(locs("local-regions.xml"))).toEqual(new Set(localPaths("region")));
  });
  it("chaque page département renvoie vers ses villes pour le même produit", () => {
    const d = JSON.parse(readFileSync("public/seo-local/departement/rhone.json", "utf8"))["/departement/rhone/flyers"];
    const links = d.internalLinks.flatMap((g: { links: { path: string }[] }) => g.links.map((l) => l.path));
    expect(links).toContain("/ville/lyon/flyers");
  });
});

describe("maillage des fiches produits", () => {
  it("chaque fiche est liée depuis la sous-rubrique indiquée dans son fil d'Ariane", () => {
    const pages = JSON.parse(readFileSync("src/seo/generated/pages.json", "utf8"));
    const products = JSON.parse(readFileSync("src/seo/generated/products.json", "utf8"));
    const missing = Object.entries<{ breadcrumb: { path: string }[] }>(products).filter(([path, p]) => {
      const parent = pages[p.breadcrumb[p.breadcrumb.length - 2]?.path];
      if (!parent || parent.path.split("/").length < 4) return false;
      const linked = [
        ...(parent.productGrid?.cards || []),
        ...(parent.internalLinks || []).flatMap((g: { links: { path: string }[] }) => g.links),
      ].some((l: { path: string }) => l.path === path);
      return !linked;
    });
    expect(missing.map(([path]) => path)).toEqual([]);
  });
});

describe("profondeur de clic", () => {
  it("toutes les rubriques, thèmes et fiches sont à 3 clics maximum de l'accueil", () => {
    const load = (f: string) => JSON.parse(readFileSync(`src/seo/generated/${f}.json`, "utf8"));
    const all: Record<string, any> = { ...load("pages"), ...load("products"), ...load("themes") };
    const links = (p: any): string[] => [
      ...(p.breadcrumb || []).map((b: any) => b.path),
      ...(p.productGrid?.cards || []).map((c: any) => c.path),
      ...(p.internalLinks || []).flatMap((g: any) => g.links.filter((l: any) => !l.external).map((l: any) => l.path)),
    ].map((x) => x.split("#")[0].split("?")[0]);
    const depth: Record<string, number> = { "/": 0 };
    const queue = ["/"];
    while (queue.length) {
      const current = queue.shift()!;
      for (const target of links(all[current])) {
        if (all[target] && depth[target] === undefined) {
          depth[target] = depth[current] + 1;
          queue.push(target);
        }
      }
    }
    const scope = Object.keys(all).filter((k) => /^\/(categorie|products|themes|catalogue)(\/|$)/.test(k));
    expect(scope.length).toBeGreaterThan(1000);
    expect(scope.filter((k) => !(depth[k] <= 3))).toEqual([]);
  });
});
