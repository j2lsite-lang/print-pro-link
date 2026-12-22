export interface QuantityProperty {
  slug: string;
  options?: Array<{ slug: string | number | null; type?: string; nullable?: boolean }>;
  rangeSets?: Array<{ printingmethod?: string; summary?: number[]; options?: Array<{ min: number; max: number; steps: number }> }>;
  optionsInSummary?: Array<string | number>;
  copyLimit?: Record<string, number>;
}
export type SupplierExclusions = Array<Array<{ property: string; options: Array<string | number> }>>;

export function isSupplierExcluded(selection: Record<string, unknown>, excludes: SupplierExclusions = []): boolean {
  return excludes.some(group => group.length > 0 && group.every(rule =>
    selection[rule.property] !== undefined && rule.options.some(value => String(value) === String(selection[rule.property]))));
}

/** Supplier ranges authorize custom quantities; options and summaries are only suggested values when ranges exist. */
export function supplierQuantities(property: QuantityProperty | undefined, selection: Record<string, unknown>, excludes: SupplierExclusions = []): number[] {
  if (!property) return [];
  const method = String(selection.printingmethod ?? "");
  const limit = property.copyLimit?.[method];
  const explicit = (property.options ?? []).filter(option => option.slug != null && !option.nullable && (!option.type || option.type === method));
  let candidates: number[] = [];
  if (property.rangeSets?.length) {
    const sets = property.rangeSets.filter(set => !set.printingmethod || set.printingmethod === method);
    for (const set of sets) for (const range of set.options ?? []) {
      if (!Number.isSafeInteger(range.min) || !Number.isSafeInteger(range.max) || !Number.isSafeInteger(range.steps)
        || range.min <= 0 || range.steps <= 0 || range.max < range.min) continue;
      const max = typeof limit === "number" ? Math.min(range.max, limit) : range.max;
      for (let value = range.min; value <= max; value += range.steps) candidates.push(value);
    }
  } else if (explicit.length) candidates = explicit.map(option => Number(option.slug));
  return [...new Set(candidates)].filter(value => Number.isSafeInteger(value) && value > 0
    && (typeof limit !== "number" || value <= limit)
    && !isSupplierExcluded({ ...selection, copies: value }, excludes.filter(group => group.some(rule => rule.property === "copies")))).sort((a, b) => a - b);
}

export function supplierSelection(product: { properties?: Array<{ slug: string; options?: Array<{ slug: string | number | null; nullable?: boolean }> }>; configurableProperties?: Array<{ slug: string; options?: Array<{ slug: string | number | null; nullable?: boolean }> }> }, selection: Record<string, unknown>): Record<string, unknown> {
  const result = { ...selection };
  for (const property of product.properties ?? product.configurableProperties ?? []) {
    if (result[property.slug] !== undefined || property.slug === "copies") continue;
    const implicit = property.options?.find(option => option.nullable && option.slug != null);
    if (implicit) result[property.slug] = implicit.slug;
  }
  return result;
}
/**
 * Next supplier-suggested quantity above `current` (explicit options and range
 * summaries), used when Print.com has no price for a quantity its range allows.
 */
export function nextSuggestedQuantity(property: QuantityProperty | undefined, selection: Record<string, unknown>, excludes: SupplierExclusions = [], current = 0): number | null {
  if (!property) return null;
  const method = String(selection.printingmethod ?? "");
  const allowed = new Set(supplierQuantities(property, selection, excludes));
  const suggested = [
    ...(property.options ?? []).filter(o => !o.type || o.type === method).map(o => Number(o.slug)),
    ...(property.rangeSets ?? []).filter(s => !s.printingmethod || s.printingmethod === method).flatMap(s => s.summary ?? []),
  ].filter(v => Number.isSafeInteger(v) && v > current && allowed.has(v)).sort((a, b) => a - b);
  return suggested[0] ?? null;
}

/** Quantities Print.com itself proposes (explicit options and summaries) among those its rules authorise. */
export function suggestedQuantities(property: QuantityProperty | undefined, selection: Record<string, unknown>, excludes: SupplierExclusions = []): number[] {
  if (!property) return [];
  const method = String(selection.printingmethod ?? "");
  const allowed = new Set(supplierQuantities(property, selection, excludes));
  const suggested = [
    ...(property.options ?? []).map(o => Number(o.slug)),
    ...(property.rangeSets ?? []).filter(s => !s.printingmethod || s.printingmethod === method).flatMap(s => s.summary ?? []),
    ...(property.optionsInSummary ?? []).map(Number),
  ];
  return [...new Set(suggested)].filter(v => allowed.has(v)).sort((a, b) => a - b);
}

/**
 * Print.com's own quantity selector for the chosen printing method: its explicit
 * options and the summary of that method's range set, restricted to authorised
 * quantities. Its wider summary list is used only when that selector is empty.
 */
export function proposedQuantities(property: QuantityProperty | undefined, selection: Record<string, unknown>, excludes: SupplierExclusions = []): number[] {
  if (!property) return [];
  const allowed = new Set(supplierQuantities(property, selection, excludes));
  const method = String(selection.printingmethod ?? "");
  const selector = [
    ...(property.options ?? []).filter(o => !o.type || o.type === method).map(o => Number(o.slug)),
    ...(property.rangeSets ?? []).filter(s => !s.printingmethod || s.printingmethod === method).flatMap(s => s.summary ?? []),
  ].filter(v => allowed.has(v));
  const wide = suggestedQuantities(property, selection, excludes);
  if (!selector.length) return wide;
  // Other quantities Print.com lists stay on offer above the selector's first one;
  // lower authorised quantities are entered freely and priced by the supplier.
  const first = Math.min(...selector);
  return [...new Set([...selector, ...wide.filter(v => v > first)])].sort((a, b) => a - b);
}

/**
 * Quantity a product sheet opens on: always the first quantity Print.com proposes
 * for the configuration, otherwise the supplier minimum. No other source (stored
 * reference, feed, single copy) can override it.
 */
export function startingQuantity(property: QuantityProperty | undefined, selection: Record<string, unknown>, excludes: SupplierExclusions = []): number | null {
  const allowed = supplierQuantities(property, selection, excludes);
  if (!allowed.length) return null;
  return proposedQuantities(property, selection, excludes)[0] ?? allowed[0];
}
