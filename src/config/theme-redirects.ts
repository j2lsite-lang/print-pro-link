/**
 * Thèmes saisonniers retirés de la navigation publique.
 *
 * Les produits et leurs fiches restent inchangés. Les anciennes adresses sont
 * redirigées vers une collection active proche, côté React et côté Worker.
 */
export const THEME_REDIRECTS: Readonly<Record<string, string>> = {
  "coupe-du-monde-2026": "/themes/events",
  "kit-du-supporter": "/themes/events",
};

export function getThemeRedirect(slug: string | undefined | null): string | null {
  if (!slug) return null;
  return THEME_REDIRECTS[slug] ?? null;
}

export function isRemovedTheme(slug: string | undefined | null): boolean {
  return getThemeRedirect(slug) !== null;
}
