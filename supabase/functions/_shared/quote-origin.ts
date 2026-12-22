import { copiesLabel, readableOptions } from './option-labels.ts';
export const SITE_ORIGIN = 'https://j2lprint.fr';

export interface QuoteOrigin {
  sku: string;
  productName: string;
  productUrl: string;
  quantity?: number | string;
  copies?: number | string;
  options?: Record<string, unknown>;
  configuration?: Record<string, unknown>;
  /** Price shown on the product sheet for this selection (HT), when one was calculated. */
  priceHt?: number;
}

/** Any page address rewritten onto the public site: never localhost or a preview host in an e-mail. */
export function publicUrl(raw?: string | null): string {
  if (!raw) return '';
  try {
    const url = new URL(String(raw), SITE_ORIGIN);
    if (!/^https?:$/.test(url.protocol)) return '';
    const params = new URLSearchParams(url.search);
    for (const key of [...params.keys()]) if (key.startsWith('__lovable')) params.delete(key);
    const query = params.toString();
    return `${SITE_ORIGIN}${url.pathname}${query ? `?${query}` : ''}${url.hash}`;
  } catch { return ''; }
}

// Only real product paths are accepted, never the quote form or an external URL.
export function productUrlFor(sku?: string | null, explicit?: string | null): string {
  if (explicit) {
    try {
      const url = new URL(explicit, SITE_ORIGIN);
      if (url.origin === SITE_ORIGIN && /^\/products\/[a-z0-9._-]+\/?$/i.test(url.pathname)) {
        return url.href;
      }
    } catch { /* Use supplier reference instead. */ }
  }
  return sku && /^[a-z0-9][a-z0-9._-]*$/i.test(sku)
    ? `${SITE_ORIGIN}/products/${sku}` : '';
}

export function originSummary(origin: QuoteOrigin | null): string {
  if (!origin) return '';
  return [
    `Produit : ${origin.productName}`,
    `Référence fournisseur : ${origin.sku}`,
    `Fiche produit : ${productUrlFor(origin.sku, origin.productUrl)}`,
    origin.copies != null ? `Quantité d'impression : ${copiesLabel(origin.copies) || origin.copies}` : '',
    ...readableOptions(origin.options).map(([k, v]) => `${k} : ${v}`),
    typeof origin.priceHt === 'number' ? `Estimation relevée sur la fiche : ${origin.priceHt.toFixed(2).replace('.', ',')} € HT` : '',
  ].filter(Boolean).join('\n');
}