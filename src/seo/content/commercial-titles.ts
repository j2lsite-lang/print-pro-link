/**
 * Titres SEO commerciaux nationaux : une seule page cible par requête principale
 * (données Search Console + Semrush France, déc. 2026) afin de limiter la
 * concurrence interne. Les pages locales restent sur « <univers> à <lieu> ».
 * Ne contient ni prix, ni promesse de tarif immédiat.
 */
export const COMMERCIAL_TITLES: Record<string, string> = {
  "/products/flyers": "Impression de flyers personnalisés",
  "/products/businesscards": "Impression de cartes de visite personnalisées",
  "/products/folders": "Impression de dépliants personnalisés",
  "/products/stapled-magazines": "Impression de brochures agrafées",
  "/products/bounded-magazines": "Impression de catalogues dos carré collé",
  "/products/posters": "Impression d'affiches personnalisées",
  "/products/banners": "Bâche publicitaire personnalisée",
  "/products/dibond": "Panneau Dibond® publicitaire personnalisé",
  "/products/roller-banners": "Roll-up et kakemono personnalisés",
  "/products/beachflags": "Beach flag publicitaire personnalisé",
  "/products/stickers": "Autocollants et stickers personnalisés",
  "/products/labels-on-roll": "Étiquettes personnalisées en rouleau",
  "/products/mugs": "Mug personnalisé avec logo",
  "/products/beer-mats": "Sous-bock publicitaire personnalisé",
  "/products/basic-advent-calendar": "Calendrier de l'avent personnalisé",
  "/products/election-boards": "Panneau électoral personnalisé",
  "/categorie/panneaux-baches-vinyles-toiles/baches-banderoles": "Banderole publicitaire et bâche sur mesure",
  "/categorie/impression-papier/cartes-visite-enveloppes": "Cartes de visite et enveloppes personnalisées",
  "/categorie/publicite-interieure": "PLV et publicité intérieure personnalisées",
  "/categorie/panneaux-baches-vinyles-toiles": "Panneaux publicitaires, bâches et vinyles",
  "/categorie/etiquettes-stickers": "Étiquettes et autocollants personnalisés",
};

/** Applique les titres commerciaux à un index de pages (chemin → page). */
export function applyCommercialTitles<T extends { title: string }>(byPath: Record<string, T>): number {
  let n = 0;
  for (const [path, title] of Object.entries(COMMERCIAL_TITLES)) {
    if (byPath[path] && byPath[path].title !== title) { byPath[path].title = title; n++; }
  }
  return n;
}
