import { describe, expect, it } from "vitest";
import { loadGeo } from "../../scripts/seo/geo-data";
import pages from "@/seo/generated/pages.json";
import { visualForPath } from "@/seo/data/catalog-visuals";
import { deptCopy } from "@/seo/content/geo-cities";
import facts from "@/seo/data/local-facts.json";

describe("géographie réelle et cartes cohérentes", () => {
  it("distingue les cinq limitrophes de l'Yonne des autres départements de la région", () => {
    const yonne = loadGeo().departments.find(d => d.slug === "yonne")!;
    expect(yonne.neighborDepartmentSlugs.sort()).toEqual(["aube", "cote-d-or", "loiret", "nievre", "seine-et-marne"]);
    const links = pages["/departement/yonne"].internalLinks;
    expect(links.find(g => g.heading === "Départements limitrophes")!.links.map(l => l.path).sort()).toEqual(yonne.neighborDepartmentSlugs.map(s => `/departement/${s}`).sort());
    expect(links.find(g => g.heading.startsWith("Autres départements"))!.links.some(l => l.path === "/departement/doubs")).toBe(true);
  });
  it("illustre et relie séparément les flyers et les cartes de visite", () => {
    const cards = pages["/departement/yonne"].productGrid!.cards;
    const flyer = cards.find(c => c.label === "Flyers et dépliants")!;
    const card = cards.find(c => c.label === "Cartes de visite")!;
    expect(flyer.path).toBe("/categorie/impression-papier/flyers-depliants-affiches");
    expect(card.path).toBe("/categorie/impression-papier/cartes-visite-enveloppes");
    expect(visualForPath(flyer.path)!.sku).not.toBe(visualForPath(card.path)!.sku);
  });
  it("écrit les faits officiels propres à l'Yonne sans les répéter", () => {
    const f = facts.departments["89"];
    const copy = deptCopy({ name: "Yonne", slug: "yonne", code: "89", region: "Bourgogne-Franche-Comté", regionSlug: "bourgogne-franche-comte", cityNames: ["Auxerre"], facts: { ...f, borderNames: ["Aube", "Côte-d'Or", "Loiret", "Nièvre", "Seine-et-Marne"] } });
    expect(copy.intro[0]).toContain("423 communes");
    expect(copy.intro[0]).toContain("Auxerre pour préfecture");
    expect(copy.sections[0].paragraphs![0]).toContain("limitrophe de l'Aube");
    expect(copy.sections[0].paragraphs![0]).not.toContain("423 communes");
  });
});
