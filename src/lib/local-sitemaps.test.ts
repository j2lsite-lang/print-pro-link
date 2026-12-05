import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";

const gsc = JSON.parse(readFileSync("scripts/seo/data/gsc-local-performance.json", "utf8")).pages as Record<string, { i: number }>;
const locs = (f: string) => [...readFileSync(`public/sitemaps/${f}`, "utf8").matchAll(/<loc>https:\/\/j2lprint\.fr([^<]+)<\/loc>/g)].map((m) => m[1]);

describe("sitemaps locaux départements et régions", () => {
  it("ne soumettent que les pages déjà vues dans Google, sans en perdre aucune", () => {
    for (const [f, scope] of [["local-departements.xml", "departement"], ["local-regions.xml", "region"]] as const) {
      const listed = locs(f);
      expect(listed.every((p) => gsc[p]?.i > 0)).toBe(true);
      const seen = Object.keys(gsc).filter((p) => p.startsWith(`/${scope}/`) && gsc[p].i > 0);
      expect(new Set(listed)).toEqual(new Set(seen));
    }
  });
});
