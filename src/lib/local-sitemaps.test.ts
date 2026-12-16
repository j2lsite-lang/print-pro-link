import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "fs";
import { isExcludedSku } from "@/config/excluded-products";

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
