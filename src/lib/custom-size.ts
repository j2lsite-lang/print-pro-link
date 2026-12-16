// Formats sur mesure Print.com : certaines tailles exigent une largeur et/ou
// une hauteur (en mm) dans la configuration, bornées par le fournisseur.
// Aucune dimension n'est inventée : seules les bornes de la fiche sont utilisées.

export type DimensionKey = "width" | "height";
export interface DimensionRule { key: DimensionKey; min: number; max: number }
export interface SizeRules { unit: "cm" | "mm"; dims: DimensionRule[] }

export const DIMENSION_LABELS: Record<DimensionKey, string> = { width: "Largeur", height: "Hauteur" };

const num = (v: unknown): number | null => {
  const n = Number(v);
  return v !== null && v !== undefined && v !== "" && Number.isFinite(n) ? n : null;
};

/** Dimensions the shopper must enter for this size option, or null when none. */
export function sizeRules(option: any): SizeRules | null {
  if (!option) return null;
  const custom = option.customSizes;
  const source = custom || option;
  const unit = String(source.sizeUnit || "mm").toLowerCase() === "cm" ? "cm" : "mm";
  const dims: DimensionRule[] = [];
  for (const [key, lo, hi] of [["width", "minWidth", "maxWidth"], ["height", "minHeight", "maxHeight"]] as const) {
    if (!custom && num(option[key]) !== null) continue; // fixed by the supplier
    const min = num(source[lo]);
    const max = num(source[hi]);
    if (min === null || max === null || max < min) continue;
    dims.push({ key, min, max });
  }
  return dims.length ? { unit, dims } : null;
}

/** Shopper input (in the displayed unit) → whole millimetres, or null. */
export function toMillimetres(input: string, unit: "cm" | "mm"): number | null {
  const n = Number(String(input ?? "").replace(",", ".").trim());
  if (!String(input ?? "").trim() || !Number.isFinite(n) || n <= 0) return null;
  return Math.round(unit === "cm" ? n * 10 : n);
}

const shown = (mm: number, unit: "cm" | "mm") => (unit === "cm" ? String(mm / 10).replace(".", ",") : String(mm));

export function rangeLabel(rule: DimensionRule, unit: "cm" | "mm"): string {
  return `de ${shown(rule.min, unit)} à ${shown(rule.max, unit)} ${unit}`;
}

/** French message for the first missing or out-of-range dimension, or null when all are valid. */
export function dimensionError(rules: SizeRules | null, values: Record<string, unknown>): string | null {
  if (!rules) return null;
  for (const rule of rules.dims) {
    const v = num(values[rule.key]);
    const label = DIMENSION_LABELS[rule.key].toLowerCase();
    if (v === null) return `Indiquez la ${label} (${rangeLabel(rule, rules.unit)}).`;
    if (v < rule.min || v > rule.max) return `La ${label} doit être comprise ${rangeLabel(rule, rules.unit)}.`;
  }
  return null;
}
