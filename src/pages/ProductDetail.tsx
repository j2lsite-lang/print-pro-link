import { initialHead } from "@/lib/seo-head";
import { hostedImage } from "@/lib/hosted-image";
import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { useParams, Link, Navigate, useLocation } from "react-router-dom";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { sizeRules, toMillimetres, dimensionError, rangeLabel, DIMENSION_LABELS, type DimensionKey } from "@/lib/custom-size";
import { getSlugRedirect, isUnavailableSku } from "@/config/excluded-products";
import { Loader2, ChevronRight, CheckCircle } from "lucide-react";
import { getProductSEOData } from "@/lib/product-seo";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getCmsCatalog, getProduct, getPrice, getShippingPossibilities } from "@/lib/printcom";
import { shippingChoices } from "@/lib/shipping";
import { supabase } from "@/integrations/supabase/client";
import { getResalePrice, getSupplierPrice, hasSupplierPrice, DESIGN_FEE_BASE } from "@/lib/pricing";
import PricingNotice from "@/components/product/PricingNotice";
import { supplierQuantities, supplierSelection, nextSuggestedQuantity, isSupplierExcluded, suggestedQuantities, startingQuantity } from "@/lib/supplier-quantities";
import { frenchValue } from "@/lib/option-labels";
import { translatePropertyTitle } from "@/lib/slug-translations";
import { openCallback } from "@/lib/callback";
import { useCart } from "@/hooks/useCart";
import OptionSelector from "@/components/product/OptionSelector";
import PriceSummary from "@/components/product/PriceSummary";
import ProductGallery from "@/components/product/ProductGallery";
import ProductSEOContent from "@/components/product/ProductSEOContent";
import PRODUCT_META_RAW from "@/seo/generated/product-meta.json";
import { useSEO } from "@/hooks/useSEO";
import { saveQuoteOrigin, productUrlFor } from "@/lib/quote-origin";
import { trackViewItem } from "@/lib/analytics";

const PRODUCT_META = PRODUCT_META_RAW as Record<string, { name: string; image?: string; intro?: string; usage?: string }>;

interface ProductOption {
  slug: string;
  name: string;
  nullable?: boolean;
  eco?: boolean;
  description?: string;
}

interface ConfigurableProperty {
  slug: string;
  title: string;
  required: boolean;
  locked?: boolean;
  options: ProductOption[];
  group?: string;
  optionsInSummary?: number[];
  rangeSets?: Array<{ options: Array<{ min: number; max: number; steps: number }>; printingmethod?: string; summary?: number[] }>;
  type?: string;
  copiesInSummary?: Record<string, number>;
  copyLimit?: Record<string, number>;
}

type ExcludeGroup = Array<{ property: string; options: Array<string | number> }>;

interface PrintComProduct {
  sku: string;
  name?: string;
  titleSingle?: string;
  titlePlural?: string;
  description?: string;
  customsDescription?: string;
  images?: string[];
  thumbnailUrl?: string;
  properties?: ConfigurableProperty[];
  configurableProperties?: ConfigurableProperty[];
  propertyGroups?: Array<{ slug: string; columnWidth?: Record<string, string>; properties: string[] }>;
  excludes?: ExcludeGroup[];
}

interface ConfigurableProp {
  slug: string;
  title: string;
  required: boolean;
  locked: boolean;
  isQuantity: boolean;
  isBoolean: boolean;
  inputType: string;
  description?: string;
  alert?: string;
  info?: string;
  options: { slug: string; name: string }[];
}

/**
 * Check if a given combination of selected options violates any exclude group.
 * An exclude group is violated when ALL its constraints are matched simultaneously.
 */
function isExcludedCombination(
  selected: Record<string, string>,
  excludes: ExcludeGroup[] | undefined,
): boolean {
  return isSupplierExcluded(selected, excludes);
}

/**
 * For a given property+optionSlug, check if selecting it would create an excluded combo.
 */
function wouldBeExcluded(
  propSlug: string,
  optionSlug: string,
  currentSelected: Record<string, string>,
  excludes: ExcludeGroup[] | undefined,
): boolean {
  const hypothetical = { ...currentSelected, [propSlug]: optionSlug };
  return isExcludedCombination(hypothetical, excludes);
}

/**
 * Pick a real, non-nullable option value provided by Print.com for a property,
 * skipping any values in `exclude`. Never invents a value — returns undefined
 * when Print.com offers no usable option.
 */
function realOptionValue(
  prop: ConfigurableProperty | undefined,
  exclude: (string | undefined)[] = [],
): string | undefined {
  if (!prop?.options?.length) return undefined;
  const candidates = prop.options
    .filter((o) => !o.nullable && o.slug != null)
    .map((o) => String(o.slug));
  return candidates.find((c) => !exclude.includes(c)) ?? candidates[0];
}

/** Parse "missing required property: X" occurrences from a Print.com error. */
function parseMissingProps(message: string): string[] {
  const out: string[] = [];
  const re = /missing required property:\s*([a-zA-Z0-9_.]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(message))) {
    if (!out.includes(m[1])) out.push(m[1]);
  }
  return out;
}

/** Parse excluded-configuration groups (key:value pairs) from a Print.com error. */
function parseExcludedGroups(message: string): Array<{ property: string; value: string }[]> {
  const groups: Array<{ property: string; value: string }[]> = [];
  const re = /excluded configuration was provided:\s*([a-zA-Z0-9_:,.]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(message))) {
    const pairs = m[1]
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.includes(":"))
      .map((s) => {
        const idx = s.indexOf(":");
        return { property: s.slice(0, idx), value: s.slice(idx + 1) };
      });
    if (pairs.length) groups.push(pairs);
  }
  return groups;
}

/**
 * Parse "option not found for property X" errors: Print.com requires the
 * property to be sent explicitly (its implicit nullable value is not applied
 * for pricing). The resolver then fills it with a real Print.com option.
 */
function parseOptionNotFound(message: string): string[] {
  const out: string[] = [];
  const re = /option not found for property\s+([a-zA-Z0-9_.-]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(message))) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}

/** Real, allowed copies values provided by Print.com for the current method. */
function copiesCandidates(cp: ConfigurableProperty | undefined, method: string | undefined, selection: Record<string, unknown> = {}, excludes: ExcludeGroup[] = []): string[] {
  return supplierQuantities(cp, { ...selection, printingmethod: method }, excludes).map(String);
}

/**
 * Locally resolve excluded combinations using Print.com's own `excludes` rules,
 * verifying each candidate fully resolves the whole config (options + copies).
 * User's size/material and explicitly-touched options are changed last; an
 * extras property whose every value is excluded is omitted so Print.com
 * auto-derives it (e.g. flyers "bundle"). Only real Print.com values are used.
 */
function resolveLocally(
  props: ConfigurableProperty[],
  copiesProp: ConfigurableProperty | undefined,
  options: Record<string, any>,
  copies: number,
  excludes: ExcludeGroup[],
  protectedKeys: Set<string>,
  pinnedKeys: Set<string> = new Set(),
): { options: Record<string, any>; copies: number } {
  const find = (s: string) => props.find((p) => p.slug === s);
  const rank = (s: string) =>
    s === "size" || s === "material" ? 4 : s === "copies" ? 3 : protectedKeys.has(s) ? 2 : 1;
  // Print.com applies a property's nullable option (e.g. finish "geen") when
  // it is omitted — exclusions must be checked against that implicit value.
  const implicit = (o: Record<string, any>) => {
    const out: Record<string, any> = { ...o };
    for (const p of props) {
      if (out[p.slug] !== undefined || p.slug === "copies") continue;
      const n = (p.options || []).find((x) => x.nullable && x.slug != null);
      if (n) out[p.slug] = String(n.slug);
    }
    return out;
  };
  const isExcl = (o: Record<string, any>) => isExcludedCombination(implicit(o), excludes);
  let it = 60;
  while (it-- > 0) {
    const sel = implicit({ ...options, copies: String(copies) });
    if (!isExcludedCombination(sel, excludes)) break;
    let acted = false;
    for (const g of excludes) {
      const violated = g.every((c) => {
        const v = sel[c.property];
        return v !== undefined && c.options.some(value => String(value) === String(v));
      });
      if (!violated) continue;
      const ordered = [...g].sort((a, b) => rank(a.property) - rank(b.property));
      for (const c of ordered) {
        if (c.property === "copies") {
          for (const cc of copiesCandidates(copiesProp, options.printingmethod, options, excludes)) {
            if (!isExcl({ ...options, copies: cc })) {
              copies = Number(cc);
              acted = true;
              break;
            }
          }
        } else {
          const prop = find(c.property);
          if (!prop) continue;
          // Une propriété épinglée a été explicitement demandée par l'API :
          // ne jamais la modifier ni la retirer localement.
          if (pinnedKeys.has(c.property)) continue;
          const cands = (prop.options || [])
            .filter((o) => !o.nullable && o.slug != null)
            .map((o) => String(o.slug));
          for (const cand of cands) {
            if (cand === options[c.property]) continue;
            if (!isExcl({ ...options, [c.property]: cand, copies: String(copies) })) {
              options[c.property] = cand;
              acted = true;
              break;
            }
          }
        }
        if (acted) break;
      }
      if (acted) break;
    }
    if (!acted) {
      // Last resort: drop an extras property whose every value is excluded.
      // Never drop a REQUIRED property — Print.com needs it for pricing
      // (e.g. folders "printingmethod"); dropping it loops forever.
      const sel2 = implicit({ ...options, copies: String(copies) });
      let dropped = false;
      for (const g of excludes) {
        const violated = g.every((c) => {
          const v = sel2[c.property];
          return v !== undefined && c.options.some(value => String(value) === String(v));
        });
        if (!violated) continue;
        const cand = [...g]
          .sort((a, b) => rank(a.property) - rank(b.property))
          .find((c) => {
            const p = find(c.property);
            return rank(c.property) === 1 && options[c.property] !== undefined && !p?.required && !pinnedKeys.has(c.property);
          });
        if (cand) {
          console.log(`[price] dropping fully-excluded extras prop '${cand.property}' (Print.com auto-fills it)`);
          delete options[cand.property];
          dropped = true;
          break;
        }
      }
      if (!dropped) break;
    }
  }
  return { options, copies };
}

/**
 * Hidden size (never shown, so no dimension can be typed): when the supplier's
 * first option is a free format, use instead the fixed format whose slug best
 * matches the shopper's visible choices (e.g. board A0 + rectangle shape).
 */
function hiddenSizeValue(prop: ConfigurableProperty, selection: Record<string, any>): string | undefined {
  const options = (prop.options || []).filter((o) => !o.nullable && o.slug != null);
  if (!options.length || !(options[0] as any).customSizes) return realOptionValue(prop);
  const fixed = options.filter((o) => !(o as any).customSizes);
  if (!fixed.length) return realOptionValue(prop);
  const chosen = new Set(Object.values(selection).flatMap((v) => String(v).toLowerCase().split(/[_\-\s]+/)));
  const score = (o: ProductOption) => String(o.slug).toLowerCase().split(/[_\-\s]+/).filter((t) => chosen.has(t)).length;
  return String(fixed.reduce((best, o) => (score(o) > score(best) ? o : best), fixed[0]).slug);
}

/** Size option currently applied (a single-option size is applied automatically). */
function selectedSizeOption(props: ConfigurableProperty[], selected: Record<string, any>): ProductOption | undefined {
  const sizeProp = props.find((p) => p.slug === "size");
  const options = (sizeProp?.options || []).filter((o) => o.slug != null);
  return options.find((o) => String(o.slug) === String(selected.size)) ?? (options.length === 1 ? options[0] : undefined);
}

/**
 * Self-correcting price request. Starts from the user's selection plus any
 * hidden REQUIRED properties (e.g. printingmethod) filled with their real
 * Print.com value, locally resolves excludes, then reacts to the API's own
 * validation errors:
 *  - "missing required property: X"  → add X using a real Print.com option
 *  - "excluded configuration ..."    → switch/omit an offending property
 * No printing method or value is ever invented or hardcoded.
 */
async function resolvePrice(
  sku: string,
  product: PrintComProduct,
  baseOptions: Record<string, any>,
  copies0: number,
  protectedKeys: Set<string>,
  copiesProp: ConfigurableProperty | undefined,
  pricedConfig: Record<string, string> | null = null,
  allowQuantityBump = false,
): Promise<{ data: any; options: Record<string, any>; copies: number }> {
  const props = product.properties || product.configurableProperties || [];
  const excludes = product.excludes || [];
  const findProp = (slug: string) => props.find((p) => p.slug === slug);
  // Pré-remplissage : toute propriété REQUISE non encore valorisée reçoit sa
  // vraie valeur Print.com AVANT le premier appel. Évite un premier appel
  // get-price rejeté en 400 (« missing required property ») dans la console.
  // Aucune valeur inventée : uniquement des options réelles de l'API.
  const prefilled: Record<string, any> = { ...baseOptions };
  for (const prop of props) {
    if (!prop.required) continue;
    if (prop.slug === "copies") continue;
    if (pricedConfig && !(prop.slug in pricedConfig)) continue;
    if (prefilled[prop.slug] !== undefined && prefilled[prop.slug] !== "") continue;
    const v = realOptionValue(prop);
    if (v !== undefined) prefilled[prop.slug] = v;
  }

  // Propriétés explicitement demandées par l'API (missing / option not found /
  // switch d'exclusion) : resolveLocally ne doit jamais les modifier ni les
  // retirer, sinon il recrée l'erreur que l'API vient de signaler.
  const pinnedKeys = new Set<string>();
  let { options, copies } = resolveLocally(props, copiesProp, prefilled, copies0, excludes, protectedKeys);
  const seen = new Set<string>();
  const triedSupplier = new Set<string>();
  // Values the API has already rejected per property — never retry them.
  const triedValues = new Map<string, Set<string>>();
  let supplierBase: Record<string, any> | null = null;
  let lastError = "";

  for (let attempt = 0; attempt < 60; attempt++) {
    const body = { ...options, copies };
    const stateKey = JSON.stringify(body);
    if (seen.has(stateKey)) {
      // État déjà tenté : au lieu d'abandonner, forcer l'exploration en
      // changeant une propriété non protégée vers une valeur jamais rejetée
      // par l'API (ex. folders : seul offset + 170gr + 500 ex. est tarifable).
      let forced = false;
      for (const prop of props) {
        const s = prop.slug;
        if (s === "copies" || s === "size" || protectedKeys.has(s)) continue;
        const rejected = triedValues.get(s);
        const alt = realOptionValue(prop, [options[s], ...(rejected ?? [])]);
        if (alt !== undefined && alt !== options[s]) {
          console.log(`[price] état déjà tenté, exploration forcée '${s}' -> '${alt}'`);
          options[s] = alt;
          pinnedKeys.add(s);
          forced = true;
          break;
        }
      }
      if (!forced) break;
      continue;
    }
    seen.add(stateKey);

    console.log(`[price] attempt ${attempt + 1} payload:`, body);

    // Never send a configuration the supplier's own exclude rules forbid:
    // reuse the same correction path as an API exclusion, without a 400.
    const localGroup = excludes.find((g: any[]) => g.length > 0 && isSupplierExcluded(body, [g]));
    if (localGroup) {
      lastError = `excluded configuration was provided: ${localGroup.map((r: any) => `${r.property}:${body[r.property]}`).join(",")},`;
    } else try {
      const data = await getPrice(sku, body);
      if (data?.error || data?.errorMessage) {
        lastError = data.errorMessage || data.error;
      } else {
        return { data, options, copies };
      }
    } catch (err: any) {
      lastError = err?.message || String(err);
    }

    console.log(`[price] attempt ${attempt + 1} error:`, lastError);

    // 1. Add any missing required properties using real Print.com values.
    // Range authorises the quantity but Print.com has no tariff for it: move to
    // the next supplier-suggested quantity instead of changing the product.
    if (allowQuantityBump && /no supplier prices found/i.test(lastError)) {
      const next = nextSuggestedQuantity(copiesProp as any, supplierSelection(product, options), excludes as any, copies);
      if (next) { copies = next; continue; }
    }
    const missing = parseMissingProps(lastError);
    if (missing.length) {
      let added = false;
      for (const slug of missing) {
        const v = realOptionValue(findProp(slug));
        if (v !== undefined && options[slug] !== v) {
          options[slug] = v;
          pinnedKeys.add(slug);
          added = true;
          console.log(`[price] added missing required '${slug}' = '${v}' (real Print.com value)`);
        }
      }
      if (added) {
        ({ options, copies } = resolveLocally(props, copiesProp, options, copies, excludes, protectedKeys, pinnedKeys));
        continue;
      }
    }

    // 1b. "option not found for property X": Print.com needs the property
    // sent explicitly — fill it with its real default value (nullable option
    // first, e.g. cover_material "none_cover").
    const notFound = parseOptionNotFound(lastError);
    if (notFound.length) {
      let added = false;
      for (const slug of notFound) {
        const prop = findProp(slug);
        if (!prop) continue;
        const nullable = (prop.options || []).find((o) => o.nullable && o.slug != null);
        const v = nullable ? String(nullable.slug) : realOptionValue(prop);
        if (v !== undefined && options[slug] !== v) {
          options[slug] = v;
          pinnedKeys.add(slug);
          added = true;
          console.log(`[price] sending explicit '${slug}' = '${v}' (real Print.com value)`);
        }
      }
      if (added) {
        ({ options, copies } = resolveLocally(props, copiesProp, options, copies, excludes, protectedKeys, pinnedKeys));
        continue;
      }
    }

    // 1c. "copies does not match any range set": the quantity is not offered
    // for the current printing method (e.g. folders offset starts at 500).
    // Snap to the nearest real Print.com rangeset value — never invented.
    if (/copies does not match any range set/i.test(lastError)) {
      const cands = copiesCandidates(copiesProp, options.printingmethod, options, excludes)
        .map(Number)
        .filter((n) => !Number.isNaN(n))
        .sort((a, b) => a - b);
      const nextQty = cands.find((n) => n >= copies) ?? cands[cands.length - 1];
      if (nextQty !== undefined && nextQty !== copies) {
        console.log(`[price] copies ${copies} not in range set, snapping to real value ${nextQty}`);
        copies = nextQty;
        continue;
      }
    }

    // 2. Resolve excluded combinations the API reports but we couldn't see locally.
    const groups = parseExcludedGroups(lastError);
    if (groups.length) {
      // Remember every value the API just rejected so we never retry it.
      for (const pairs of groups) {
        for (const pair of pairs) {
          if (!triedValues.has(pair.property)) triedValues.set(pair.property, new Set());
          triedValues.get(pair.property)?.add(pair.value);
        }
      }
      // size/material are changed last, and never when the user chose them.
      const rank = (s: string) =>
        (s === "size" || s === "material") && protectedKeys.has(s)
          ? 4
          : s === "size" || s === "material"
            ? 2.5
            : s === "copies"
              ? 3
              : protectedKeys.has(s)
                ? 2
                : 1;
      let changed = false;
      for (const pairs of groups) {
        const ordered = [...pairs].sort((a, b) => rank(a.property) - rank(b.property));
        for (const pair of ordered) {
          if (pair.property === "copies") {
            for (const cc of copiesCandidates(copiesProp, options.printingmethod, options, excludes)) {
              if (cc !== String(copies) && !seen.has(JSON.stringify({ ...options, copies: Number(cc) }))) {
                copies = Number(cc);
                changed = true;
                break;
              }
            }
          } else {
            const prop = findProp(pair.property);
            if (!prop) continue;
            // Never change a value the user explicitly chose.
            if (protectedKeys.has(pair.property)) continue;
            const forbidden = [
              ...pairs.filter((p) => p.property === pair.property).map((p) => p.value),
              ...(triedValues.get(pair.property) ?? []),
            ];
            const alt = realOptionValue(prop, [...forbidden, options[pair.property]]);
            if (alt !== undefined && alt !== options[pair.property]) {
              // Skip alternatives that lead to an already-tried state.
              if (seen.has(JSON.stringify({ ...options, [pair.property]: alt, copies }))) continue;
              console.log(`[price] excluded combo, switching '${pair.property}' -> '${alt}'`);
              options[pair.property] = alt;
              pinnedKeys.add(pair.property);
              changed = true;
            }
          }
          if (changed) break;
        }
        if (changed) break;
      }
      if (changed) {
        // Repasser par resolveLocally en protégeant les clés épinglées :
        // il peut retirer une propriété optionnelle devenue entièrement
        // exclue (ex. positions_front sur les t-shirts) sans toucher aux
        // valeurs explicitement demandées par l'API (pinnedKeys).
        ({ options, copies } = resolveLocally(props, copiesProp, options, copies, excludes, protectedKeys, pinnedKeys));
        continue;
      }
      // Aucune alternative disponible : si une propriété du groupe exclu est
      // valorisée et que TOUTES ses valeurs ont été rejetées par l'API (ex.
      // positions_front sur les t-shirts : tous les marquages sont exclus en
      // petite quantité), la retirer pour que Print.com la dérive
      // automatiquement. Jamais une propriété épinglée ou choisie par
      // l'utilisateur ; une propriété requise n'est retirée que si toutes ses
      // options sont épuisées.
      for (const pairs of groups) {
        const ordered = [...pairs].sort((a, b) => rank(a.property) - rank(b.property));
        for (const pair of ordered) {
          if (pair.property === "copies") continue;
          const prop = findProp(pair.property);
          if (!prop) continue;
          if (protectedKeys.has(pair.property) || pinnedKeys.has(pair.property)) continue;
          if (options[pair.property] === undefined) continue;
          const allValues = (prop.options || []).filter((o) => !o.nullable && o.slug != null).map((o) => String(o.slug));
          const rejected = triedValues.get(pair.property) ?? new Set<string>();
          const exhausted = allValues.length > 0 && allValues.every((v) => rejected.has(v) || v === String(options[pair.property]));
          if (prop.required && !exhausted) continue;
          console.log(`[price] excluded combo, dropping '${pair.property}' (all values excluded, Print.com auto-fills it)`);
          delete options[pair.property];
          changed = true;
          break;
        }
        if (changed) break;
      }
      if (changed) continue;
    }

    // 3. "no supplier prices found": the combination is valid but not produced.
    // Try other REAL values of non-protected properties (never size/material
    // or options the user touched), one change at a time.
    if (/no supplier prices/i.test(lastError)) {
      if (!supplierBase) supplierBase = { ...options };
      let changed = false;
      for (const prop of props) {
        const slug = prop.slug;
        if (slug === "copies" || slug === "size" || slug === "material") continue;
        if (protectedKeys.has(slug) || options[slug] === undefined) continue;
        if (triedSupplier.has(slug)) continue;
        const cands = (prop.options || [])
          .filter((o) => !o.nullable && o.slug != null)
          .map((o) => String(o.slug))
          .filter((c) => c !== String(options[slug]));
        for (const cand of cands) {
          const next = { ...options, [slug]: cand };
          const r = resolveLocally(props, copiesProp, { ...next }, copies, excludes, protectedKeys);
          const key = JSON.stringify({ ...r.options, copies: r.copies });
          if (seen.has(key)) continue;
          console.log(`[price] no supplier price, trying '${slug}' -> '${cand}'`);
          ({ options, copies } = r);
          changed = true;
          break;
        }
        if (!changed) {
          triedSupplier.add(slug);
          // Exhausted: restore the original value before trying the next property.
          if (supplierBase && supplierBase[slug] !== undefined) options[slug] = supplierBase[slug];
        }
        if (changed) break;
      }
      if (changed) continue;
    }

    break; // Unrecognised / unresolvable error
  }

  throw new Error(lastError || "Price resolution failed");
}

/**
 * Set defaults that avoid excluded combinations.
 * Try each option; if the first creates an exclusion, try others.
 */
function buildValidDefaults(
  allProps: ConfigurableProperty[],
  excludes: ExcludeGroup[] | undefined,
  hiddenSlugs: Set<string> = new Set(),
): Record<string, string> {
  const defaults: Record<string, string> = {};

  // First pass: set all defaults naively.
  // Hidden properties (columnWidth.reseller === "hidden") are optional per the
  // Print.com API: omit them entirely instead of guessing the first slug, which
  // previously produced invalid configurations (400 "failed to validate").
  for (const prop of allProps) {
    if (prop.slug === "copies") continue;
    if (hiddenSlugs.has(prop.slug)) continue;
    if (!prop.options?.length) continue;
    const nonNullable = prop.options.filter((o) => !o.nullable);
    if (nonNullable.length === 0) continue;
    if (prop.locked || prop.required) {
      defaults[prop.slug] = String(nonNullable[0].slug);
    }
  }

  // Omitted properties are priced by Print.com with their nullable option
  // (e.g. finish "geen"): check exclusions against that implicit value, and
  // give such a property a real visible default when the implicit one is excluded.
  const withImplicit = (d: Record<string, string>) => {
    const out = { ...d };
    for (const p of allProps) {
      if (out[p.slug] !== undefined || p.slug === "copies" || hiddenSlugs.has(p.slug)) continue;
      const n = (p.options || []).find((o) => o.nullable && o.slug != null);
      if (n) out[p.slug] = String(n.slug);
    }
    return out;
  };
  for (const g of excludes || []) {
    const sel = withImplicit(defaults);
    const hit = g.every((c) => sel[c.property] !== undefined && c.options.includes(sel[c.property]));
    if (!hit) continue;
    for (const c of g) {
      if (defaults[c.property] !== undefined) continue;
      const prop = allProps.find((p) => p.slug === c.property);
      const alt = prop?.options.find(
        (o) => !o.nullable && o.slug != null &&
          !isExcludedCombination(withImplicit({ ...defaults, [c.property]: String(o.slug) }), excludes),
      );
      if (alt) { defaults[c.property] = String(alt.slug); break; }
    }
  }

  // Second pass: fix any excluded combinations
  let maxIterations = 10;
  while (maxIterations-- > 0 && isExcludedCombination(withImplicit(defaults), excludes)) {
    let fixed = false;
    for (const prop of allProps) {
      if (prop.slug === "copies" || !prop.options?.length) continue;
      if (hiddenSlugs.has(prop.slug)) continue;
      if (!defaults[prop.slug]) continue;

      const nonNullable = prop.options.filter((o) => !o.nullable);
      for (const opt of nonNullable) {
        const test = { ...defaults, [prop.slug]: String(opt.slug) };
        if (!isExcludedCombination(withImplicit(test), excludes)) {
          defaults[prop.slug] = String(opt.slug);
          fixed = true;
          break;
        }
      }
      if (fixed) break;
    }
    if (!fixed) break; // Can't resolve, give up
  }

  return defaults;
}

export default function ProductDetail() {
  const { sku } = useParams<{ sku: string }>();
  const { addItem, updateItem, items: cartItems } = useCart();
  const location = useLocation();
  // Basket line being edited ("Modifier"), read once when the sheet opens.
  const editedLineRef = useRef<{ configuration?: Record<string, unknown>; copies: number } | null>(null);
  const editedId = (location.state as { replaceCartItem?: string } | null)?.replaceCartItem;
  editedLineRef.current = (editedId && cartItems.find((i) => i.id === editedId && i.sku === sku)) || null;
  const [addedOpen, setAddedOpen] = useState(false);
  const [addedReplaced, setAddedReplaced] = useState(false);

  const [product, setProduct] = useState<PrintComProduct | null>(null);
  const [categoryImageUrl, setCategoryImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [includeDesignFee, setIncludeDesignFee] = useState(false);

  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState("");
  const [quantityOptions, setQuantityOptions] = useState<{ slug: string; name: string }[]>([]);
  const [customQuantityAllowed, setCustomQuantityAllowed] = useState(false);
  const [customQuantityMode, setCustomQuantityMode] = useState(false);

  const [priceResult, setPriceResult] = useState<any>(null);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [shippingOptions, setShippingOptions] = useState<any[]>([]);
  const [shippingLoading, setShippingLoading] = useState(false);

  const [productImages, setProductImages] = useState<string[]>([]);

  // Tracks options the user explicitly changed (so the price resolver keeps
  // their choices and only auto-adjusts hidden/auto properties when needed).
  const customQuantityRef = useRef(false);
  const [quantityHint, setQuantityHint] = useState("");
  const quantityHintRef = useRef("");
  const [quantityBounds, setQuantityBounds] = useState<{ min: number; step: number } | null>(null);
  // Saisie brute (unité affichée) des dimensions d'un format sur mesure.
  const [dimensionInputs, setDimensionInputs] = useState<Record<string, string>>({});
  const touchedKeysRef = useRef<Set<string>>(new Set());
  // Exact supplier configuration behind the catalogue/Merchant price, if any.
  const pricedConfigRef = useRef<Record<string, string> | null>(null);
  // Last fully-resolved machine options (incl. hidden required props) used for
  // the successful price call — reused for shipping so payloads stay consistent.
  const resolvedOptionsRef = useRef<Record<string, any>>({});
  const priceRequestRef = useRef(0);
  const shippingRequestRef = useRef(0);
  const trackedProductRef = useRef<string | null>(null);
  const invalidatePrice = useCallback(() => {
    priceRequestRef.current += 1;
    shippingRequestRef.current += 1;
    resolvedOptionsRef.current = {};
    setPriceResult(null);
    setPriceLoading(false);
    setPriceError(null);
    setShippingOptions([]);
    setShippingLoading(false);
  }, []);

  // Displayed name: identical to the prerendered (Googlebot) name.
  const productName =
    (sku && PRODUCT_META[sku]?.name) || product?.titleSingle || product?.name || sku || "Produit";
  const productMetaImage = sku ? PRODUCT_META[sku]?.image : undefined;
  useEffect(() => {
    if (!sku || trackedProductRef.current === sku || (!product && !PRODUCT_META[sku])) return;
    trackedProductRef.current = sku;
    trackViewItem({ item_id: sku, item_name: productName });
  }, [sku, product, productName]);
  /** Selected characteristics in French, without the supplier's hidden technical identifiers. */
  const describeSelection = (configuration: Record<string, unknown>): Record<string, string> => {
    const props = product?.properties || product?.configurableProperties || [];
    const hidden = new Set<string>((product?.propertyGroups || [])
      .filter((group) => group.columnWidth?.reseller === "hidden").flatMap((group) => group.properties));
    const options: Record<string, string> = {};
    for (const [key, value] of Object.entries(configuration)) {
      if (key === "copies" || key === "summary_image" || key === "article_number") continue;
      if (key === "width" || key === "height") { options[`${DIMENSION_LABELS[key]} (mm)`] = String(value); continue; }
      const prop = props.find(p => p.slug === key);
      if (!prop || hidden.has(key)) continue;
      const name = prop.options?.find(o => String(o.slug) === String(value))?.name;
      // Yes/no choices read "Oui"/"Non" whatever verb the supplier uses ("Rainer", "Optimiser"…).
      const yesNo = String(value) === "yes" || String(value) === "no";
      options[translatePropertyTitle(key, prop.title)] = yesNo ? frenchValue(value) : name || frenchValue(value);
    }
    return options;
  };
  useEffect(() => {
    if (!sku || !product) return;
    const configuration = { ...resolvedOptionsRef.current, ...selectedOptions, ...(quantity ? { copies: quantity } : {}) };
    const options = describeSelection(configuration);
    const priceHt = hasSupplierPrice(priceResult) ? getResalePrice(priceResult) + (includeDesignFee ? DESIGN_FEE_BASE : 0) : undefined;
    saveQuoteOrigin({ sku, productName, productUrl: productUrlFor(sku, `https://j2lprint.fr${window.location.pathname}${window.location.search}`), quantity: 1, copies: quantity || undefined, options, configuration, priceHt });
  }, [sku, product, productName, selectedOptions, quantity, priceResult, includeDesignFee]);
  // Sur une page prérendue, conserver exactement le titre et la description
  // transmis à Google au lieu de les remplacer après chargement.
  const prerendered = initialHead && initialHead.path === window.location.pathname && initialHead.title ? initialHead : null;
  useSEO({
    title: prerendered?.title || `${productName} – Impression personnalisée`,
    description: prerendered?.description ? prerendered.description : product?.description
      ? product.description.slice(0, 155)
      : `Configurez ${productName} et demandez un devis chez J2L Print. Impression professionnelle, tarif sur devis et livraison en France.`,
    ogType: "product",
    ogImage: productMetaImage,
  });
  useEffect(() => {
    if (!sku) return;

    setLoading(true);
    setError(null);
    setProduct(null);
    setSelectedOptions({}); setDimensionInputs({});
    setQuantity("");
    setQuantityOptions([]);
    setPriceResult(null);
    setPriceError(null);
    setProductImages([]);
    touchedKeysRef.current = new Set();
    resolvedOptionsRef.current = {};
    pricedConfigRef.current = null;
    invalidatePrice();
    setIncludeDesignFee(false);

    getProduct(sku)
      .then((data: PrintComProduct) => {
        setProduct(data);
        const allProps = data.properties || data.configurableProperties || [];
        // Hidden properties are optional per Print.com — omit them entirely.
        const hiddenSlugs = new Set<string>();
        for (const group of data.propertyGroups || []) {
          if (group.columnWidth?.reseller === "hidden") {
            group.properties.forEach((s) => hiddenSlugs.add(s));
          }
        }
        const defaults = buildValidDefaults(allProps, data.excludes, hiddenSlugs);
        // Start from the exact configuration priced for the catalogue/Merchant
        // feed when it is still valid for the live product definition.
        return fetch(`/price-configs/${encodeURIComponent(sku)}.json`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
          .then((reference: { options?: Record<string, string>; copies?: number } | null) => {
            // "Modifier" from the quote basket reopens the line's own selection and
            // quantity, never the sheet's starting configuration.
            const editing = editedLineRef.current;
            const lineOptions = editing?.configuration && Object.fromEntries(Object.entries(editing.configuration)
              .filter(([k]) => k !== "copies" && k !== "width" && k !== "height").map(([k, v]) => [k, String(v)]));
            // Custom sizes keep the sheet's own entry fields: such a line is re-entered by the shopper.
            const lineValid = !!lineOptions && editing!.configuration!.width == null && editing!.configuration!.height == null && Object.entries(lineOptions).every(([k, v]) =>
              allProps.find((p) => p.slug === k)?.options?.some((o) => String(o.slug) === v));
            const cfg = lineValid ? { options: lineOptions!, copies: editing!.copies } : reference;
            const seeded = { ...defaults };
            const valid = cfg?.options && Object.entries(cfg.options).every(([k, v]) =>
              allProps.find((p) => p.slug === k)?.options?.some((o) => String(o.slug) === String(v)));
            // Opening quantity: the reference one only when Print.com both authorises
            // and proposes it, otherwise the smallest quantity Print.com proposes.
            const lineCopies = lineValid && supplierQuantities(allProps.find((p) => p.slug === "copies"),
              supplierSelection(data, cfg!.options!), data.excludes).includes(editing!.copies) ? editing!.copies : null;
            const start = lineCopies ?? (valid ? startingQuantity(allProps.find((p) => p.slug === "copies"),
              supplierSelection(data, cfg!.options!), data.excludes, typeof cfg?.copies === "number" ? cfg.copies : null) : null);
            if (valid && start != null && !isSupplierExcluded({ ...cfg!.options, copies: start }, data.excludes)) {
              for (const prop of allProps) delete seeded[prop.slug];
              pricedConfigRef.current = cfg!.options!;
              // Only visible properties become the shopper's selection.
              for (const [k, v] of Object.entries(cfg!.options!)) if (!hiddenSlugs.has(k)) seeded[k] = v;
              setQuantity(String(start));
              if (lineCopies != null) {
                // The basket quantity is kept even when it is not in the suggested list.
                customQuantityRef.current = true;
              }
            }
            setSelectedOptions(seeded);
          });
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));

    if (sku === "folders") {
      // The synced row only contains Print.com's SVG icon for this SKU.
      // Read its real photo and icon directly from the Print.com CMS source.
      getCmsCatalog().then((cms) => {
        const assets = cms?.asset as Record<string, { file?: string }> | undefined;
        const cmsProducts = cms?.product as Record<string, {
          sku?: string;
          icon?: { id?: string };
          image?: { id?: string };
          images?: Array<{ id?: string }>;
        }> | undefined;
        const cmsProduct = Object.values(cmsProducts || {}).find((item) => item?.sku === "folders");
        if (!cmsProduct || !assets) return;

        const assetUrl = (id?: string) => {
          const file = id ? assets[id]?.file : undefined;
          return file ? hostedImage(`https:${file}`) : null;
        };
        const urls = [
          assetUrl(cmsProduct.icon?.id),
          assetUrl(cmsProduct.image?.id),
          ...(cmsProduct.images || []).map((image) => assetUrl(image.id)),
        ].filter((url): url is string => Boolean(url));
        const uniqueUrls = Array.from(new Set(urls));
        if (uniqueUrls.length > 0) setProductImages(uniqueUrls);
      }).catch(() => undefined);
    } else {
      supabase
        .from("product_images")
        .select("image_url")
        .eq("sku", sku)
        .order("sort_order", { ascending: true })
        .then(({ data: imgs }) => {
          if (imgs && imgs.length > 0) {
            setProductImages(imgs.map((i) => hostedImage(i.image_url)));
          }
        });
    }

    supabase
      .from("product_category_mappings")
      .select("category_id")
      .eq("sku", sku)
      .limit(1)
      .maybeSingle()
      .then(async ({ data: mapping }) => {
        if (!mapping?.category_id) return;
        const { data: category } = await supabase
          .from("product_categories")
          .select("image_url, parent_id")
          .eq("id", mapping.category_id)
          .maybeSingle();
        if (category?.image_url) { setCategoryImageUrl(category.image_url); return; }
        if (category?.parent_id) {
          const { data: parent } = await supabase
            .from("product_categories")
            .select("image_url")
            .eq("id", category.parent_id)
            .maybeSingle();
          if (parent?.image_url) setCategoryImageUrl(parent.image_url);
        }
      });
  }, [sku]);

  // Handle option change with exclude validation
  const handleOptionChange = useCallback((propSlug: string, value: string) => {
    invalidatePrice();
    customQuantityRef.current = false;
    setCustomQuantityMode(false);
    touchedKeysRef.current.add(propSlug);
    setSelectedOptions((prev) => {
      const next = { ...prev, [propSlug]: value };
      if (propSlug === "size") {
        delete next.width;
        delete next.height;
        touchedKeysRef.current.delete("width");
        touchedKeysRef.current.delete("height");
        setDimensionInputs({});
      }

      // If this creates an excluded combination, try to fix other conflicting props
      if (product?.excludes && isExcludedCombination(next, product.excludes)) {
        const allProps = product.properties || product.configurableProperties || [];
        for (const group of product.excludes) {
          // Check if this group is now violated
          const allMatch = group.every((c) => {
            const v = next[c.property];
            return v !== undefined && c.options.some(value => String(value) === String(v));
          });
          if (!allMatch) continue;

          // Find the other constraint (not the one we just changed) and switch it
          for (const constraint of group) {
            if (constraint.property === propSlug || touchedKeysRef.current.has(constraint.property)) continue;
            const prop = allProps.find((p) => p.slug === constraint.property);
            if (!prop) continue;
            const nonNullable = prop.options.filter((o) => !o.nullable);
            const alternative = nonNullable.find((o) => !constraint.options.some(value => String(value) === String(o.slug)));
            if (alternative) {
              next[constraint.property] = String(alternative.slug);
              break;
            }
          }
        }
      }

      return next;
    });
  }, [product]);

  // Fetch shipping estimate
  const fetchShipping = useCallback(async (copies: number) => {
    if (!sku) return;
    const request = ++shippingRequestRef.current;
    setShippingLoading(true);
    try {
      // Reuse the exact machine options that produced a valid price (includes
      // hidden required props like printingmethod). Falls back to the visible
      // selection if a price hasn't resolved yet.
      const resolved = resolvedOptionsRef.current;
      const source =
        resolved && Object.keys(resolved).length > 0 ? resolved : selectedOptions;
      const cleanOptions: Record<string, any> = {};
      for (const [key, value] of Object.entries(source)) {
        if (value !== undefined && value !== null && value !== "") {
          cleanOptions[key] = value;
        }
      }
      const body = {
        address: { country: "FR" },
        item: { sku, options: { ...cleanOptions, copies } },
      };
      const data = await getShippingPossibilities(body);
      if (request !== shippingRequestRef.current) return;
      const options = shippingChoices(data);
      setShippingOptions(options);
    } catch {
      if (request === shippingRequestRef.current) setShippingOptions([]);
    } finally {
      if (request === shippingRequestRef.current) setShippingLoading(false);
    }
  }, [sku, selectedOptions]);


  // Fetch price
  const fetchPrice = useCallback(async () => {
    if (!sku || !product) return;
    const request = ++priceRequestRef.current;
    setPriceResult(null);

    const allProps = product.properties || product.configurableProperties || [];

    // Hidden property groups (reseller === "hidden") are not shown to the user
    // but may still be REQUIRED by the API (e.g. printingmethod). We compute
    // them here so they can be injected into the payload with their real value.
    const hiddenSlugs = new Set<string>();
    for (const group of product.propertyGroups || []) {
      if (group.columnWidth?.reseller === "hidden") {
        group.properties.forEach((s) => hiddenSlugs.add(s));
      }
    }

    // Validation: block the call if a required VISIBLE option is missing,
    // instead of sending an invalid payload.
    for (const prop of allProps) {
      if (prop.slug === "copies") continue;
      if (hiddenSlugs.has(prop.slug)) continue;
      if (!prop.required) continue;
      // Print.com priced the reference configuration without this property.
      if (pricedConfigRef.current && !(prop.slug in pricedConfigRef.current)) continue;
      if (!prop.options?.length) {
        if ((prop.type === "float" || prop.type === "text") && !selectedOptions[prop.slug]) {
          setPriceError(`Veuillez sélectionner « ${prop.title} ».`);
          return;
        }
        continue;
      }
      const hasNonNullable = prop.options.some((o) => !o.nullable);
      if (hasNonNullable && !selectedOptions[prop.slug]) {
        setPriceResult(null);
        setPriceError(`Veuillez sélectionner « ${prop.title} ».`);
        return;
      }
    }

    // Les combinaisons exclues sont résolues par resolvePrice (ajustement
    // local des options/quantité avec les vraies valeurs Print.com) — ne pas
    // bloquer ici, sinon des produits tarifables (ex. t-shirts) restent sans prix.

    setPriceLoading(true);
    setPriceError(null);

    try {
      const copies = Number(quantity);
      if (!Number.isSafeInteger(copies) || copies <= 0) {
        setPriceResult(null);
        setPriceError("Sélectionnez une quantité valide.");
        return;
      }

      // Visible user selection.
      const cleanOptions: Record<string, any> = {};
      for (const [key, value] of Object.entries(selectedOptions)) {
        if (value !== undefined && value !== null && value !== "") {
          cleanOptions[key] = value;
        }
      }
      // Format sur mesure : Print.com exige largeur/hauteur (mm) ; ne jamais
      // les envoyer pour un format fixe, ni demander un prix sans elles.
      const dimRules = sizeRules(selectedSizeOption(allProps, selectedOptions));
      for (const key of ["width", "height"]) {
        if (dimRules?.dims.some((d) => d.key === key) && cleanOptions[key] !== undefined) cleanOptions[key] = Number(cleanOptions[key]);
        else delete cleanOptions[key];
      }
      const dimError = dimensionError(dimRules, cleanOptions);
      if (dimError) {
        setPriceResult(null);
        setPriceError(dimError);
        return;
      }

      // Inject hidden REQUIRED properties with the real value provided by
      // Print.com (e.g. printingmethod). User selection takes precedence.
      const hiddenRequired: Record<string, any> = {};
      for (const prop of allProps) {
        if (!hiddenSlugs.has(prop.slug)) continue;
        // Hidden values of the priced reference configuration (not shown, so
        // they never restrict the visible choices).
        const priced = pricedConfigRef.current?.[prop.slug];
        if (priced !== undefined) { hiddenRequired[prop.slug] = priced; continue; }
        if (!prop.required) continue;
        if (pricedConfigRef.current) continue;
        const v = prop.slug === "size" ? hiddenSizeValue(prop, cleanOptions) : realOptionValue(prop);
        if (v !== undefined) hiddenRequired[prop.slug] = v;
      }

      const baseOptions = { ...hiddenRequired, ...cleanOptions };
      const authorized = supplierQuantities(allProps.find(p => p.slug === "copies"), supplierSelection(product, baseOptions), product.excludes);
      if (!authorized.includes(copies)) throw new Error("excluded quantity");

      console.log("[price] request context:", {
        sku,
        product: product.titleSingle || product.name || sku,
        availableProps: allProps.map((p) => p.slug),
        hiddenRequired: Object.keys(hiddenRequired),
        selectedOptions: cleanOptions,
        copies,
      });

      const copiesProp = allProps.find((p) => p.slug === "copies");
      const protectedSelection = new Set(touchedKeysRef.current);
      // Pass 1 keeps the quantity; pass 2 (only if no tariff exists at all)
      // moves to the next quantity Print.com suggests.
      const run = (bump: boolean) => resolvePrice(sku, product, baseOptions, copies, protectedSelection,
        copiesProp, pricedConfigRef.current, bump);
      const { data, options, copies: resolvedCopies } = await run(false).catch(() => run(true));

      if (request !== priceRequestRef.current) return;
      for (const key of protectedSelection) {
        if (String(options[key] ?? "") !== String(selectedOptions[key] ?? "")) {
          throw new Error("excluded user selection");
        }
      }
      if (!hasSupplierPrice(data)) throw new Error("No valid supplier price");
      if (!supplierQuantities(copiesProp, supplierSelection(product, options), product.excludes).includes(resolvedCopies)) {
        throw new Error("excluded quantity");
      }
      resolvedOptionsRef.current = options;
      // Keep the visible selection identical to what was actually priced.
      const sync: Record<string, string> = {};
      for (const prop of allProps) {
        if (prop.slug === "copies" || hiddenSlugs.has(prop.slug)) continue;
        const v = options[prop.slug];
        if (v !== undefined && String(v) !== selectedOptions[prop.slug]) sync[prop.slug] = String(v);
      }
      if (Object.keys(sync).length) setSelectedOptions((prev) => ({ ...prev, ...sync }));
      // Never display a price for a quantity other than the one priced: if
      // Print.com required a higher minimum, show that real quantity.
      if (resolvedCopies !== copies) setQuantity(String(resolvedCopies));
      setPriceResult(data);
      // Fetch shipping estimate for France with the resolved config.
      fetchShipping(resolvedCopies);
    } catch (err: any) {
      if (request !== priceRequestRef.current) return;
      console.error("[price] error:", err?.message || err);
      setPriceResult(null);
      resolvedOptionsRef.current = {};
      const msg = err?.message || "";
      if (msg === "excluded quantity") {
        setPriceError(`Quantité non autorisée par le fournisseur. ${quantityHintRef.current}`.trim());
      } else if (msg.includes("validate") || msg.includes("required") || msg.includes("excluded")) {
        setPriceError("Combinaison non proposée par le fournisseur. Modifiez vos options.");
      } else {
        setPriceError("Tarif sur devis : le prix fournisseur n'est pas disponible pour le moment.");
      }
    } finally {
      if (request === priceRequestRef.current) setPriceLoading(false);
    }
  }, [sku, product, selectedOptions, quantity]);

  useEffect(() => {
    if (!product) return;
    const props = product.properties || product.configurableProperties || [];
    const method = selectedOptions.printingmethod || resolvedOptionsRef.current.printingmethod
      || realOptionValue(props.find(p => p.slug === "printingmethod"));
    const selection = supplierSelection(product, { ...selectedOptions, printingmethod: method });
    const allowed = supplierQuantities(props.find(p => p.slug === "copies"), selection, product.excludes);
    const cp = props.find(p => p.slug === "copies");
    const picks = suggestedQuantities(cp, selection, product.excludes);
    if (!picks.length && allowed.length) picks.push(allowed[0]);
    if (quantity && allowed.includes(Number(quantity)) && !picks.includes(Number(quantity))) {
      picks.push(Number(quantity));
      picks.sort((a, b) => a - b);
    }
    setQuantityOptions(picks.map(value => ({ slug: String(value), name: String(value) })));
    // Free entry only when Print.com authorises more quantities than the suggested list.
    setCustomQuantityAllowed(allowed.length > picks.length);
    // Supplier minimum and step, shown with the free entry and when a quantity is refused.
    const step = allowed.length > 1 ? allowed[1] - allowed[0] : 0;
    const regular = step > 0 && allowed.every((value, index) => index === 0 || value - allowed[index - 1] === step);
    const hint = !allowed.length ? "" : regular
      ? `Quantités acceptées par le fournisseur : de ${allowed[0]} à ${allowed[allowed.length - 1].toLocaleString("fr-FR")} exemplaires${step > 1 ? `, par paliers de ${step}` : ""}.`
      : `Minimum fournisseur : ${allowed[0]} exemplaires, par paliers (choisissez une quantité proposée).`;
    quantityHintRef.current = hint;
    setQuantityHint(hint);
    setQuantityBounds(allowed.length ? { min: allowed[0], step: regular ? step : 1 } : null);
    if (!customQuantityRef.current && (!quantity || !allowed.includes(Number(quantity)))) {
      invalidatePrice();
      // Same opening rule as the first display: never an arbitrary single copy.
      const start = startingQuantity(cp, selection, product.excludes);
      setQuantity(start != null ? String(start) : "");
    }
  }, [product, selectedOptions, quantity, invalidatePrice]);

  useEffect(() => {
    if (!sku || !product) return;
    invalidatePrice();
    const timer = setTimeout(fetchPrice, 800);
    return () => {
      clearTimeout(timer);
      priceRequestRef.current += 1;
      shippingRequestRef.current += 1;
    };
  }, [fetchPrice]);

  // Signale la barre d'action mobile pour décaler les boutons flottants
  useEffect(() => {
    document.body.classList.add("has-sticky-cta");
    return () => document.body.classList.remove("has-sticky-cta");
  }, []);



  // Build configurable props — filter out excluded options per property
  const configurableProps: ConfigurableProp[] = useMemo(() => {
    const allProps = product?.properties || product?.configurableProperties || [];
    if (allProps.length === 0) return [];

    const hiddenSlugs = new Set<string>();
    for (const group of product?.propertyGroups || []) {
      if (group.columnWidth?.reseller === "hidden") {
        group.properties.forEach((s) => hiddenSlugs.add(s));
      }
    }

    return allProps
      .filter((prop) => !hiddenSlugs.has(prop.slug))
      .filter((prop) => prop.slug !== "summary_image")
      .filter((prop) => {
        if (prop.slug === "copies") return true;
        if (!prop.options?.length) return prop.type === "float" || prop.type === "text";
        const nonNullable = prop.options.filter((o) => !o.nullable);
        return nonNullable.length > 0;
      })
      .filter((prop) => !prop.locked || prop.options.length > 1)
      .map((prop) => {
        const isBooleanToggle =
          prop.options.length === 2 &&
          prop.options.some((o) => ["non", "no", "sans"].includes(String(o.name ?? o.slug ?? "").toLowerCase())) &&
          prop.options.some((o) => ["oui", "yes", "avec"].includes(String(o.name ?? o.slug ?? "").toLowerCase()));

        // Hide only options excluded by the shopper's own choices; automatic
        // defaults adapt instead (handleOptionChange + resolver), so the
        // starting configuration never locks the other formats/papers.
        const userChoices = Object.fromEntries(Object.entries(selectedOptions)
          .filter(([k]) => touchedKeysRef.current.has(k)));
        const filteredOptions = prop.options
          .filter((o) => o.slug != null)
          .filter((o) => !wouldBeExcluded(prop.slug, String(o.slug), userChoices, product?.excludes));

        return {
          slug: prop.slug,
          title: prop.title,
          required: prop.required,
          locked: prop.locked || false,
          isQuantity: prop.slug === "copies" || prop.slug === "quantity",
          isBoolean: isBooleanToggle,
          inputType: filteredOptions.length > 0 ? "select" : prop.type || "text",
          options: filteredOptions.map((o) => ({ slug: String(o.slug), name: o.name || (String(o.slug) === "custom" ? "Format sur mesure" : o.name) })),
        };
      })
      .filter((p) => p.options.length > 0 || p.inputType === "float" || p.inputType === "text");
  }, [product, selectedOptions]);

  // Règle globale : seuls les choix indispensables au prix restent visibles.
  // Les propriétés à une seule option sont appliquées automatiquement (masquées).
  const ESSENTIAL_RE = /(size|format|dimension|width|height|taille|printingmethod|printtype|printing|sides|colou?rs?|impression|recto|material|paper|papier|mati[eè]re|grammage|weight)/i;
  const EXCLUDE_RE = /(finish|lamin|coating|pellic|vernis|fold|pli|corner|coin|packag|emball|delivery|livraison|proof|bat|perfor|drill|trou|numbering)/i;
  const isEssential = (p: { slug: string; title: string }) => {
    const key = `${p.slug} ${p.title}`;
    return ESSENTIAL_RE.test(key) && !EXCLUDE_RE.test(key);
  };
  const choiceProps = configurableProps.filter((p) => !p.isQuantity && (p.options.length > 1 || p.inputType === "float" || p.inputType === "text"));
  const mainProps = choiceProps.filter((p) => !p.isBoolean && isEssential(p));
  const advancedSelectProps = choiceProps.filter((p) => !p.isBoolean && !isEssential(p));
  const booleanProps = choiceProps.filter((p) => p.isBoolean);
  const advancedCount = advancedSelectProps.length + booleanProps.length;
  const dimensionRules = sizeRules(selectedSizeOption(product?.properties || product?.configurableProperties || [], selectedOptions));
  const handleDimensionChange = (key: DimensionKey, raw: string) => {
    if (!dimensionRules) return;
    invalidatePrice();
    setDimensionInputs((prev) => ({ ...prev, [key]: raw }));
    const mm = toMillimetres(raw, dimensionRules.unit);
    touchedKeysRef.current.add(key);
    setSelectedOptions((prev) => {
      const next = { ...prev };
      if (mm === null) delete next[key];
      else next[key] = String(mm);
      return next;
    });
  };

  const handleAddToCart = () => {
    if (!sku || !product || priceLoading || !hasSupplierPrice(priceResult)) return;
    const copies = Number(quantity);
    const props = product.properties || product.configurableProperties || [];
    if (!supplierQuantities(props.find(p => p.slug === "copies"), supplierSelection(product, resolvedOptionsRef.current), product.excludes).includes(copies)) return;

    const readableOptions = describeSelection(resolvedOptionsRef.current);

    const line = {
      sku,
      productName,
      productUrl: productUrlFor(sku, `https://j2lprint.fr${window.location.pathname}${window.location.search}`),
      options: readableOptions,
      quantity: 1,
      copies,
      unitPrice: priceResult ? getResalePrice(priceResult) + (includeDesignFee ? DESIGN_FEE_BASE : 0) : null,
      supplierPriceHT: getSupplierPrice(priceResult),
      includeDesignFee,
      configuration: { ...resolvedOptionsRef.current, copies },
      currency: "EUR",
      fileUrl: null,
      originalFileName: null,
    };
    // "Modifier" from the quote basket: the reconfigured product replaces its line.
    const replaceId = (location.state as { replaceCartItem?: string } | null)?.replaceCartItem;
    const replaced = !!replaceId && cartItems.some((i) => i.id === replaceId && i.sku === sku);
    if (replaced) updateItem(replaceId!, line);
    else addItem(line);
    setAddedReplaced(replaced);
    setAddedOpen(true);
  };

  const images = productImages.length > 0 ? productImages : (product?.images || []);
  const thumbnailUrl = product?.thumbnailUrl || null;

  // Supplier: deprecated/seasonal slugs must redirect to a real active product,
  // and excluded products without a target show a clean "no longer available" page.
  const redirectTarget = getSlugRedirect(sku);
  if (redirectTarget) {
    return <Navigate to={`/products/${redirectTarget}`} replace />;
  }
  if (isUnavailableSku(sku)) {
    return (
      <div className="container py-20 text-center space-y-6">
        <h1 className="font-display text-2xl font-bold text-foreground">
          Ce produit n'est plus disponible
        </h1>
        <p className="text-muted-foreground max-w-xl mx-auto">
          Ce produit ne fait plus partie de notre catalogue permanent. Découvrez nos affiches
          standards, disponibles dans tous les formats.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link to="/products/posters" className="pill font-semibold text-sm">
            Voir les affiches standards
          </Link>
          <Link to="/products" className="pill font-semibold text-sm">
            Retour au catalogue
          </Link>
        </div>
      </div>
    );
  }


  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Print.com temporarily unreachable (rate limit, outage): keep the page indexable
  // and offer a quote request — never a blank page, never an invented price.
  if (error && sku && PRODUCT_META[sku] && /\[(429|5\d\d)\]|Failed to fetch|NetworkError/i.test(error)) {
    return (
      <div className="container py-16 lg:py-20 max-w-2xl text-center" data-testid="product-fallback">
        <h1 className="text-3xl font-bold mb-4">{productName}</h1>
        <p className="text-muted-foreground mb-2">
          Le configurateur de ce produit est momentanément indisponible.
        </p>
        <p className="text-muted-foreground mb-8">
          Tarif sur devis : décrivez votre besoin, nous vous répondons avec un prix établi selon votre configuration.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link to="/#devis" className="pill font-semibold text-sm">Demander un devis</Link>
          <button type="button" className="pill text-sm font-semibold" onClick={() => openCallback(productName)}>Être rappelé</button>
          <button type="button" className="pill text-sm" onClick={() => window.location.reload()}>
            Réessayer
          </button>
          <Link to="/products" className="pill text-sm">Retour au catalogue</Link>
        </div>
      </div>
    );
  }

  if (error || !product) {
    if (typeof document !== "undefined") {
      let robots = document.querySelector('meta[name="robots"]');
      if (!robots) {
        robots = document.createElement("meta");
        robots.setAttribute("name", "robots");
        document.head.appendChild(robots);
      }
      robots.setAttribute("content", "noindex, follow");
    }
    return (
      <div className="container py-20 text-center">
        <p className="text-destructive">Erreur : {error || "Produit introuvable"}</p>
      </div>
    );
  }

  return (
    <div className="container pt-12 pb-8 lg:pt-16">
      <nav className="flex items-center gap-2 text-sm text-muted-foreground mb-6">
        <Link to="/products" className="hover:text-primary transition-colors">Catalogue</Link>
        <ChevronRight className="h-3 w-3" />
        <span className="text-foreground">{productName}</span>
      </nav>

      <div className="mb-8 flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
        <div className="w-full lg:w-[45%] shrink-0">
          <ProductGallery
            images={images}
            productName={productName}
            fallbackImage={categoryImageUrl || thumbnailUrl}
          />
        </div>
        <div className="w-full lg:w-[55%]">
          <div className="rounded-xl border border-border bg-card p-5 lg:p-6 space-y-4">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
              {productName}
            </h1>

            <p className="text-sm text-muted-foreground leading-relaxed">
              {(sku && PRODUCT_META[sku]?.intro) || getProductSEOData(productName, sku).intro}
            </p>

            {product.description && (
              <p className="text-sm text-muted-foreground leading-relaxed">
                {product.description}
              </p>
            )}

            <div className="flex flex-wrap gap-3 text-xs text-muted-foreground pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5">
                <CheckCircle className="h-3.5 w-3.5 text-primary" /> Délai selon configuration
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5">
                <CheckCircle className="h-3.5 w-3.5 text-primary" /> Vérification fichiers
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5">
                <CheckCircle className="h-3.5 w-3.5 text-primary" /> tarif sur devis
              </span>
            </div>
            <PricingNotice />
          </div>

          {/* Configurateur — sous la description, à droite de la photo */}
          <div className="mt-6 space-y-6">
            {/* Quantity */}
            {quantityOptions.length > 0 && customQuantityMode && customQuantityAllowed ? (
              <div className="space-y-2">
                <label htmlFor="custom-copies" className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1">
                  Quantité (exemplaires) <span className="text-destructive">*</span>
                </label>
                <Input id="custom-copies" aria-label="Quantité (exemplaires)" type="number" min={quantityBounds?.min ?? 1} step={quantityBounds?.step ?? 1} value={quantity}
                  onChange={event => { customQuantityRef.current = true; invalidatePrice(); setQuantity(event.target.value); }} />
                {quantityHint && <p className="text-xs text-muted-foreground">{quantityHint}</p>}
                <button type="button" className="text-xs text-primary underline"
                  onClick={() => { setCustomQuantityMode(false); customQuantityRef.current = false; invalidatePrice(); setQuantity(""); }}>
                  Choisir dans les quantités proposées
                </button>
              </div>
            ) : quantityOptions.length > 0 ? (
              <OptionSelector
                title="Quantité (exemplaires)"
                slug="copies"
                options={customQuantityAllowed
                  ? [...quantityOptions, { slug: "__custom__", name: "Autre quantité…" }]
                  : quantityOptions}
                selectedValue={quantity}
                onSelect={(value) => {
                  if (value === "__custom__") { setCustomQuantityMode(true); return; }
                  customQuantityRef.current = false; invalidatePrice(); setQuantity(value);
                }}
                required
                inputType="select"
              />
            ) : (
              <p className="text-sm text-destructive">Aucune quantité fournisseur disponible pour cette configuration.</p>
            )}

            <div className="space-y-5">
              {mainProps.map((prop) => (
                <OptionSelector
                  key={prop.slug}
                  title={prop.title}
                  slug={prop.slug}
                  options={prop.options}
                  selectedValue={selectedOptions[prop.slug] || ""}
                  onSelect={(val) => handleOptionChange(prop.slug, val)}
                  required={prop.required}
                  locked={prop.locked}
                  inputType={prop.inputType}
                />
              ))}

              {dimensionRules && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {dimensionRules.dims.map((rule) => (
                    <div key={rule.key} className="space-y-2">
                      <label htmlFor={`dimension-${rule.key}`} className="text-xs font-bold text-foreground uppercase tracking-wider flex items-center gap-1">
                        {DIMENSION_LABELS[rule.key]} ({dimensionRules.unit})
                        <span className="text-destructive">*</span>
                      </label>
                      <Input id={`dimension-${rule.key}`} type="text" inputMode="decimal"
                        value={dimensionInputs[rule.key] ?? ""}
                        onChange={(event) => handleDimensionChange(rule.key, event.target.value)} />
                      <p className="text-xs text-muted-foreground">{rangeLabel(rule, dimensionRules.unit)}</p>
                    </div>
                  ))}
                </div>
              )}

              {advancedCount > 0 && (
                <details className="group rounded-lg border border-border bg-card/40">
                  <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-bold uppercase tracking-wider text-foreground">
                    <span>Options avancées ({advancedCount})</span>
                    <span className="text-muted-foreground transition-transform group-open:rotate-180">▾</span>
                  </summary>
                  <div className="space-y-5 px-4 pb-4 pt-1">
                    <p className="text-xs text-muted-foreground">Choix les plus courants déjà présélectionnés — à modifier seulement si besoin.</p>
                    {advancedSelectProps.map((prop) => (
                      <OptionSelector
                        key={prop.slug}
                        title={prop.title}
                        slug={prop.slug}
                        options={prop.options}
                        selectedValue={selectedOptions[prop.slug] || ""}
                        onSelect={(val) => handleOptionChange(prop.slug, val)}
                        required={prop.required}
                        locked={prop.locked}
                        inputType={prop.inputType}
                      />
                    ))}
                    {booleanProps.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {booleanProps.map((prop) => (
                          <OptionSelector
                            key={prop.slug}
                            title={prop.title}
                            slug={prop.slug}
                            options={prop.options}
                            selectedValue={selectedOptions[prop.slug] || ""}
                            onSelect={(val) => handleOptionChange(prop.slug, val)}
                            required={prop.required}
                            locked={prop.locked}
                            inputType={prop.inputType}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </details>
              )}
            </div>

            <PriceSummary
              priceResult={priceResult}
              priceLoading={priceLoading}
              priceError={priceError}
              onAddToCart={handleAddToCart}
              onCallback={() => openCallback(productName)}
              onRetryPrice={fetchPrice}
              disabled={priceLoading || !hasSupplierPrice(priceResult)}
              selectedOptions={selectedOptions}
              configurableProps={configurableProps}
              includeDesignFee={includeDesignFee}
              onToggleDesignFee={setIncludeDesignFee}
              shippingOptions={shippingOptions}
              shippingLoading={shippingLoading}
              copies={quantity}
            />
          </div>
        </div>
      </div>


      {/* Use cases — moved below configurator */}
      <div className="mt-10 space-y-4">
        <h2 className="font-display text-xl font-semibold text-foreground">
          À quoi sert {productName.toLowerCase()} ?
        </h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          {(sku && PRODUCT_META[sku]?.usage) || getProductSEOData(productName, sku).useCases}
        </p>
      </div>

      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-card p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            {priceLoading ? (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm">Calcul…</span>
              </div>
            ) : priceError ? (
              <p className="text-sm text-destructive">Erreur prix</p>
            ) : priceResult ? (
              <div><p className="text-xs text-muted-foreground">Estimation HT · hors livraison</p><p className="text-xl font-bold text-foreground font-display">
                {(getResalePrice(priceResult) + (includeDesignFee ? DESIGN_FEE_BASE : 0)).toFixed(2).replace(".", ",")} € HT
              </p></div>
            ) : (
              <p className="text-sm text-muted-foreground">Configurez les options</p>
            )}
          </div>
          <Button onClick={handleAddToCart} disabled={priceLoading || !hasSupplierPrice(priceResult)} size="lg">
            Ajouter au devis
          </Button>
        </div>
      </div>

      <div className="h-20 lg:hidden" />

      <Dialog open={addedOpen} onOpenChange={setAddedOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-primary" />
              {addedReplaced ? "Produit modifié dans votre panier de devis" : "Produit ajouté à votre panier de devis"}
            </DialogTitle>
            <DialogDescription>{productName}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setAddedOpen(false)}>Continuer mes achats</Button>
            <Button asChild>
              <Link to="/cart">Voir mon panier de devis</Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ProductSEOContent
        productName={productName}
        sku={sku}
        description={product.description}
        options={mainProps.map((p) => ({
          title: p.title,
          values: p.options.map((o) => o.name),
        }))}
      />
    </div>
  );
}
