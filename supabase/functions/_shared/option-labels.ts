// French, customer-readable rendering of a product selection (cart, e-mails).
const VALUES: Record<string, string> = {
  yes: 'Oui', no: 'Non', true: 'Oui', false: 'Non', none: 'Aucun',
  custom: 'Format sur mesure', standard: 'Standard', quick: 'Rapide', express: 'Express',
};
const SKIPPED = new Set(['exemplaires', 'quantité', 'quantite', 'copies', 'article_number', 'summary_image']);

/** Raw supplier identifier (sheet_size, plano_delivery…), never a readable French title. */
export const isTechnicalKey = (key: string) => /^[a-z0-9]+([_-][a-z0-9]+)*$/.test(key);

export function frenchValue(value: unknown): string {
  if (value && typeof value === 'object') {
    const v = value as { name?: unknown; slug?: unknown };
    return frenchValue(v.name ?? v.slug ?? '');
  }
  const text = String(value ?? '').trim();
  if (VALUES[text.toLowerCase()]) return VALUES[text.toLowerCase()];
  return /^[a-z0-9]+(_[a-z0-9]+)+$/.test(text) ? text.replace(/_/g, ' ') : text;
}

/** Selected characteristics as [label, value] pairs, without technical identifiers or the quantity. */
export function readableOptions(options?: Record<string, unknown> | null): Array<[string, string]> {
  return Object.entries(options || {})
    .filter(([key]) => !SKIPPED.has(key.toLowerCase()) && !isTechnicalKey(key))
    .map(([key, value]) => [key, frenchValue(value)] as [string, string])
    .filter(([, value]) => value !== '' && value !== '—');
}

export const copiesLabel = (copies: unknown) => {
  const n = Number(copies);
  return Number.isFinite(n) && n > 0 ? `${n.toLocaleString('fr-FR')} exemplaire${n > 1 ? 's' : ''}` : '';
};
