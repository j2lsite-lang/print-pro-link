import { describe, it, expect } from "vitest";
import { sizeRules, toMillimetres, dimensionError } from "./custom-size";

const custom = { slug: "custom", customSizes: { maxHeight: 10000, maxWidth: 1210, minHeight: 50, minWidth: 50, sizeUnit: "CM" } };
const banner = { slug: "60_cm_width", width: 600, minHeight: 600, maxHeight: 3500, sizeUnit: "cm" };
const fixed = { slug: "100_x_100_cm", width: 1000, height: 1000 };

describe("formats sur mesure", () => {
  it("un format libre exige largeur et hauteur dans les bornes du fournisseur", () => {
    expect(sizeRules(custom)).toEqual({ unit: "cm", dims: [{ key: "width", min: 50, max: 1210 }, { key: "height", min: 50, max: 10000 }] });
  });
  it("une largeur fixe n'exige que la hauteur ; un format fixe n'exige rien", () => {
    expect(sizeRules(banner)).toEqual({ unit: "cm", dims: [{ key: "height", min: 600, max: 3500 }] });
    expect(sizeRules(fixed)).toBeNull();
  });
  it("convertit la saisie en millimètres entiers", () => {
    expect(toMillimetres("12,5", "cm")).toBe(125);
    expect(toMillimetres("340", "mm")).toBe(340);
    expect(toMillimetres("", "cm")).toBeNull();
    expect(toMillimetres("-3", "cm")).toBeNull();
  });
  it("bloque une dimension absente ou hors bornes, accepte une dimension valide", () => {
    const rules = sizeRules(custom);
    expect(dimensionError(rules, {})).toMatch(/largeur/);
    expect(dimensionError(rules, { width: 500 })).toMatch(/hauteur/);
    expect(dimensionError(rules, { width: 2000, height: 500 })).toMatch(/largeur doit être comprise de 5 à 121 cm/);
    expect(dimensionError(rules, { width: 500, height: 300 })).toBeNull();
    expect(dimensionError(null, {})).toBeNull();
  });
});
