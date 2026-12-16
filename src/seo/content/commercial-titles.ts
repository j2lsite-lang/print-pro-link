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
  "/products/reusable-cups": "Gobelet réutilisable personnalisé",
  "/products/election-flyers-fr": "Impression de circulaires et bulletins de vote",
  "/categorie/publicite-exterieure/panneaux-accessoires-ext": "Panneau publicitaire extérieur personnalisé",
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

/**
 * Compléments rédactionnels issus des mots-clés fournis par le client : une
 * seule page cible par requête, uniquement pour des produits réellement au
 * catalogue. `sentence` est ajoutée au premier paragraphe d'introduction
 * (repris à l'identique par la fiche visible), `description` remplace la
 * méta-description. Aucune caractéristique ni prestation n'est ajoutée.
 */
export const KEYWORD_COPY: Record<string, { description?: string; sentence?: string }> = {
  "/products/posters": {
    sentence: "Cette fiche sert aussi à imprimer vos affiches électorales et affiches de campagne municipale, dans les formats proposés.",
  },
  "/products/election-flyers-fr": {
    description: "Impression de circulaires et bulletins de vote pour campagne municipale : formats A4, A5, A6, recto ou recto verso. Tarif sur devis, livraison en France.",
  },
  "/categorie/publicite-exterieure/panneaux-accessoires-ext": {
    description: "Panneau publicitaire extérieur : panneau électoral, lettres de façade et panneaux d'extérieur à configurer en ligne. Tarif sur devis, livraison en France.",
  },
};

/** Applique les compléments de mots-clés ; sans effet si déjà appliqués. */
export function applyKeywordCopy<T extends { description?: string; intro?: string[] }>(byPath: Record<string, T>): number {
  let n = 0;
  for (const [path, copy] of Object.entries(KEYWORD_COPY)) {
    const page = byPath[path];
    if (!page) continue;
    if (copy.description && page.description !== copy.description) { page.description = copy.description; n++; }
    if (copy.sentence && page.intro?.length && !page.intro[0].includes(copy.sentence)) {
      page.intro = [`${page.intro[0]} ${copy.sentence}`, ...page.intro.slice(1)];
      n++;
    }
  }
  return n;
}
