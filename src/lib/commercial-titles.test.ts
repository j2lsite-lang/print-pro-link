import { describe, it, expect } from "vitest";
import products from "@/seo/generated/products.json";
import pages from "@/seo/generated/pages.json";
import { COMMERCIAL_TITLES } from "@/seo/content/commercial-titles";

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
});
