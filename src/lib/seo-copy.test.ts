import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "fs";
import { resolve } from "path";
import { injectIntoShell } from "@/seo/render";
import type { SeoPage } from "@/seo/types";
import { catalogAliases } from "../../scripts/seo/catalog-aliases";
import { editorialPages } from "../../scripts/seo/editorial-pages";
import { detectFamily, isAccessoryProduct } from "./product-seo";
import { selectRelatedProducts, type RelatedProductCandidate } from "../seo/related-products";

// Règle commerciale : J2L Print fonctionne sur demande de devis ; aucun texte SEO
// ne doit promettre un prix immédiat ni une commande entièrement en ligne.
const BANNED = /prix (affiché|immédiat|en direct)|s'affiche (immédiatement|en ligne)|voir le prix|se configurent en ligne|entièrement en ligne|commandez en ligne|(?:prix|tarifs?)[^.!?\n"`]{0,80}(?:en direct|immédiatement|aussitôt|directement|instantanément)|se personnalise et se commande en ligne|commande 100 % en ligne|tout se commande|composer ma commande en ligne|lancez votre commande en ligne|commande en ligne, livraison|tout se configure en ligne/i;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(resolve(dir, e.name)) : /\.(json|html|ts|tsx|js|txt)$/.test(e.name) && !e.name.includes(".test.") ? [resolve(dir, e.name)] : []);
}

describe("familles et produits associés", () => {
  it("reconnaît les pluriels et distingue les accessoires des supports imprimés", () => {
    expect(detectFamily("Menus/Cartes de restaurant", "menus")).toBe("menu");
    expect(detectFamily("Calendrier de bureau avec chevalet", "bureau-calendar")).toBe("calendar");
    expect(detectFamily("Stylos Contour", "budget-pen-contour")).toBe("pen");
    expect(detectFamily("Cadre pour bâche", "banner-frame")).toBeNull();
    expect(isAccessoryProduct("Cadre pour bâche", "banner-frame")).toBe(true);
    expect(detectFamily("Bâche publicitaire imprimée", "banners")).toBe("banner");
  });

  it("privilégie la même famille et exclut les produits sans rapport", () => {
    const product = (sku: string, name: string, family: string | null, subcategoryIds = ["general"]): RelatedProductCandidate =>
      ({ sku, name, family, subcategoryIds, topId: "goodies" });
    const current = product("pen-a", "Stylo A", "pen");
    const selected = selectRelatedProducts(current, [
      current,
      product("pen-b", "Stylo B", "pen"),
      product("pen-c", "Stylo C", "pen", ["papeterie"]),
      product("mug-a", "Mug A", "mug"),
      product("other", "Autre produit", null, ["autre"]),
    ]);
    expect(selected.map((p) => p.sku)).toEqual(["pen-b", "pen-c", "mug-a"]);
    expect(selected.some((p) => p.sku === "other")).toBe(false);
  });

  it("associe les menus uniquement à des produits de restauration pertinents", () => {
    const product = (sku: string, name: string): RelatedProductCandidate =>
      ({ sku, name, family: sku === "menus" || sku === "placemats" ? "menu" : null, subcategoryIds: ["catering"], topId: "papier" });
    const candidates = [
      product("menus", "Menus/Cartes de restaurant"),
      product("placemats", "Sets de table"),
      product("beer-mats", "Sous-bock"),
      product("paper-coasters", "Sous-bock en papier"),
      product("consumption-vouchers", "Tickets boissons"),
      product("card-sleeve-flipcover", "Pochette pour carte"),
      product("wooden-block-stand", "Porte-carte en bois"),
      product("desk-pads", "Sous-main de bureau"),
      product("plates", "Assiette"),
    ];
    expect(selectRelatedProducts(candidates[0], candidates).map((p) => p.sku)).toEqual([
      "placemats", "beer-mats", "paper-coasters", "consumption-vouchers", "card-sleeve-flipcover", "wooden-block-stand",
    ]);
  });

  it("relie la page Kakémonos aux véritables fiches du catalogue", () => {
    const pages = JSON.parse(readFileSync(resolve("src/seo/generated/pages.json"), "utf8")) as Record<string, SeoPage>;
    const cards = pages["/categorie/publicite-interieure/kakemono"].productGrid?.cards;
    expect(cards?.map((card) => card.path)).toEqual([
      "/products/roller-banners",
      "/products/x-banners",
      "/products/cardboard-roller-banners",
      "/products/segrollr",
      "/products/table-roll-up-banner",
    ]);
  });
});

describe("textes SEO conformes au fonctionnement sur devis", () => {
  it("pages, produits et thèmes générés", () => {
    for (const f of ["pages", "products", "themes", "product-meta"]) {
      const txt = readFileSync(resolve("src/seo/generated", `${f}.json`), "utf8");
      expect(txt.match(BANNED)?.[0] ?? null).toBeNull();
    }
  });
  it("pages locales générées", () => {
    const bad = files(resolve("public/seo-local")).filter((f) => BANNED.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
  it("sources et fichiers publics, y compris descriptions répétées des cartes", () => {
    const bad = ["src", "scripts", "public", "supabase"].flatMap((dir) => files(resolve(dir)))
      .filter((f) => BANNED.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
  it("HTML prérendu de toutes les pages, catégories, produits et pages locales", () => {
    const shell = readFileSync(resolve("index.html"), "utf8");
    const pages = JSON.parse(readFileSync(resolve("src/seo/generated/pages.json"), "utf8")) as Record<string, SeoPage>;
    const inventories = ["pages", "products", "themes"].map((f) => resolve("src/seo/generated", `${f}.json`))
      .concat(files(resolve("public/seo-local")));
    const all = inventories.flatMap((f) => Object.values(JSON.parse(readFileSync(f, "utf8")) as Record<string, SeoPage>))
      .concat(Object.values(catalogAliases(pages)), editorialPages());
    const bad = all.filter((page) => BANNED.test(injectIntoShell(shell, page))).map((page) => page.path);
    expect(bad).toEqual([]);
  }, 30000);
});

describe("Titres SEO — longueur", () => {
  it("n'ajoute le nom du site que si le titre reste sous 60 caractères", async () => {
    const { fullTitle } = await import("@/seo/title");
    expect(fullTitle("Impression de flyers à Paris")).toBe("Impression de flyers à Paris | J2L Print");
    const long = "Emballages et sacs personnalisés à Sotteville-lès-Rouen";
    expect(fullTitle(long)).toBe(long);
    expect(fullTitle("Imprimerie en ligne | J2L Print")).toBe("Imprimerie en ligne | J2L Print");
  });
});
