import { describe, it, expect } from "vitest";
import products from "@/seo/generated/products.json";
import pages from "@/seo/generated/pages.json";
import { COMMERCIAL_TITLES, KEYWORD_COPY } from "@/seo/content/commercial-titles";
import { HOME_POPULAR, HOME_FAQ } from "@/seo/content/home";
import { LOCAL_KEYWORDS } from "../../scripts/seo/build-local";

const all = { ...(pages as Record<string, { title: string }>), ...(products as Record<string, { title: string }>) };

describe("titres commerciaux nationaux", () => {
  it("chaque requête principale cible une seule page, sans doublon de titre", () => {
    for (const [path, title] of Object.entries(COMMERCIAL_TITLES)) {
      expect(all[path]?.title).toBe(title);
      const same = Object.entries(all).filter(([, p]) => p.title === title).map(([k]) => k);
      expect(same).toEqual([path]);
    }
  });
  it("aucun titre n'annonce un prix ou un tarif immédiat", () => {
    for (const t of Object.values(COMMERCIAL_TITLES)) expect(t).not.toMatch(/prix|€|pas cher|immédiat/i);
  });
  it("aucun contenu de mots-clés ne cite un concurrent ou une marque non garantie", () => {
    const text = JSON.stringify([COMMERCIAL_TITLES, KEYWORD_COPY, HOME_POPULAR, HOME_FAQ, LOCAL_KEYWORDS]);
    expect(text).not.toMatch(/realisa|real print|vent d'ouest|cr[eé]adh[eé]sif|ecocup|post-?it|akilux|akylux/i);
  });
  it("les méta-descriptions ajoutées restent sous 160 caractères", () => {
    for (const c of Object.values(KEYWORD_COPY)) if (c.description) expect(c.description.length).toBeLessThanOrEqual(160);
  });
  it("chaque complément vise une page réelle et y figure (fiche ou rubrique)", () => {
    const full = { ...(pages as Record<string, any>), ...(products as Record<string, any>) };
    for (const [path, c] of Object.entries(KEYWORD_COPY)) {
      const page = full[path];
      expect(page, path).toBeTruthy();
      if (c.description) expect(page.description).toBe(c.description);
      if (c.sentence) expect(page.intro[0]).toContain(c.sentence);
      if (c.section) expect(page.sections.map((s: any) => s.heading)).toContain(c.section.heading);
      for (const f of c.faq || []) expect(page.faq.map((x: any) => x.q)).toContain(f.q);
    }
  });
});
