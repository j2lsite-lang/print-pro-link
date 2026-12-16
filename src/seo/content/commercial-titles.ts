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
  "/products/sticky-notes": "Notes adhésives repositionnables personnalisées",
  "/products/fan": "Éventail personnalisé en bambou avec logo",
  "/products/fan-rainbow": "Éventail personnalisé arc-en-ciel avec logo",
  "/products/stamps": "Tampon personnalisé avec logo",
  "/products/telescopic-backdrops": "Photocall personnalisé autoportant",
  "/products/polypropylene": "Panneau alvéolaire en polypropylène imprimé",
  "/products/carbon-copy-pads": "Carnet autocopiant personnalisé (bloc autocopiant)",
  "/products/presentation-folders": "Pochette à rabats personnalisée (chemise à rabat)",
  "/products/namebadges": "Porte-badge personnalisé pour salon et événement",
  "/products/flat-cut-letters": "Lettres découpées pour enseigne personnalisée",
  "/products/fc-transfer": "Transfert textile couleur pour logo",
  "/products/softshell-jacket-with-hood": "Veste softshell personnalisée à capuche avec logo",
  "/products/bucket-hats": "Chapeau bob personnalisé avec logo",
  "/categorie/textiles-accessoires/vetements": "T-shirt, sweat et polo personnalisés avec logo",
  "/categorie/textiles-accessoires/marquage-transferts-textiles": "Transfert textile et marquage de vêtements",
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
 * méta-description, `section` et `faq` sont repris par la fiche visible. Aucune caractéristique ni prestation n'est ajoutée.
 */
export interface KeywordCopy {
  description?: string;
  sentence?: string;
  /** Bloc H2 + paragraphe ajouté après la première section. */
  section?: { heading: string; paragraph: string };
  /** Questions ajoutées à la FAQ (page visible et données structurées). */
  faq?: { q: string; a: string }[];
}

export const KEYWORD_COPY: Record<string, KeywordCopy> = {
  "/products/posters": {
    sentence: "Cette fiche sert aussi à imprimer vos affiches électorales et affiches de campagne municipale, dans les formats proposés.",
    faq: [{ q: "Peut-on imprimer une affiche commerciale ou promotionnelle ?", a: "Oui : la même fiche sert aux affiches commerciales, promotionnelles ou événementielles. Choisissez le format et le papier proposés, puis envoyez votre fichier, vérifié avant impression." }],
  },
  "/products/election-flyers-fr": {
    description: "Impression de circulaires et bulletins de vote pour campagne municipale : formats A4, A5, A6, recto ou recto verso. Tarif sur devis, livraison en France.",
  },
  "/categorie/publicite-exterieure/panneaux-accessoires-ext": {
    description: "Panneau publicitaire extérieur : panneau électoral, lettres de façade et panneaux d'extérieur à configurer en ligne. Tarif sur devis, livraison en France.",
  },
  "/products/stickers": {
    sentence: "Un sticker personnalisé se commande ici du format A7 au format A4, avec pelliculage brillant ou mat.",
  },
  "/products/sticky-notes": {
    description: "Notes adhésives repositionnables personnalisées : 8 formats dont 75 x 75 mm et 105 x 75 mm, imprimées à votre logo. Tarif sur devis, livraison en France.",
    section: { heading: "Bloc de notes repositionnables imprimé à votre logo", paragraph: "Les notes adhésives repositionnables sont des blocs de feuillets à bande adhésive, à coller sur un écran, un dossier ou un bureau. J2L Print les imprime à vos couleurs dans les formats proposés sur cette fiche, sur papier de 80 ou 95 g/m²." },
    faq: [{ q: "Quels formats de notes repositionnables personnalisées proposez-vous ?", a: "Huit formats, de 69 x 63 mm à 150 x 105 mm, dont le carré 75 x 75 mm. Le format se choisit en ligne et le tarif vous est communiqué sur devis." }],
  },
  "/products/fan": {
    description: "Éventail personnalisé en bambou avec votre logo : marquage 50 x 5 mm ou 30 x 5 mm, à partir de 250 exemplaires. Tarif sur devis, livraison en France.",
    sentence: "Cet éventail personnalisé sert aussi bien d'objet publicitaire que de cadeau d'invités pour un mariage ou un événement d'été.",
    faq: [{ q: "Peut-on commander un éventail personnalisé pour un mariage ?", a: "Oui, dans les quantités proposées, à partir de 250 exemplaires : la zone de marquage (50 x 5 mm ou 30 x 5 mm) peut reprendre des prénoms ou une date." }],
  },
  "/products/stamps": {
    description: "Tampon personnalisé avec votre logo ou votre texte : 8 formats de 27 x 10 mm à 82 x 25 mm. Tarif sur devis, configuration en ligne et livraison en France.",
    section: { heading: "Tampon personnalisé pour entreprise, commerce ou association", paragraph: "Un tampon personnalisé reprend votre logo, votre adresse ou une mention à apposer sur vos documents, sacs et emballages. Choisissez l'un des formats proposés, puis transmettez votre fichier : il est vérifié avant fabrication." },
  },
  "/products/telescopic-backdrops": {
    description: "Photocall personnalisé autoportant imprimé sur toile : 5 formats de 140 x 235 cm à 300 x 235 cm pour salon, soirée ou conférence. Tarif sur devis.",
    section: { heading: "Photocall personnalisé pour salon, soirée et événement", paragraph: "Le photocall est un mur d'image devant lequel vos invités se font photographier : votre logo apparaît sur chaque cliché. Ce modèle autoportant, imprimé sur toile, existe en cinq formats de 140 x 235 cm à 300 x 235 cm." },
  },
  "/products/polypropylene": {
    description: "Panneau alvéolaire en polypropylène imprimé recto ou recto verso, avec œillets en option, pour un affichage temporaire. Tarif sur devis, livraison en France.",
    section: { heading: "Panneau alvéolaire en polypropylène cannelé", paragraph: "Le polypropylène alvéolaire, aussi appelé polypropylène cannelé, est une plaque légère à structure creuse, courante pour les panneaux de chantier, d'agence immobilière ou de signalétique temporaire. Il s'imprime ici en recto ou recto verso, avec des œillets en option." },
  },
  "/products/carbon-copy-pads": {
    description: "Carnet autocopiant personnalisé (bloc autocopiant) : formats A4, A5, A6, portrait ou paysage, pour bons de commande, de livraison ou factures. Tarif sur devis.",
    sentence: "Ce carnet autocopiant sert de carnet de bons de commande, de bons de livraison ou de factures en plusieurs exemplaires.",
  },
  "/products/presentation-folders": {
    description: "Pochette à rabats personnalisée (chemise à rabat) : 4 formats, papier de 280 à 400 g/m², pelliculage brillant, mat ou soft touch. Tarif sur devis.",
    sentence: "La pochette à rabat range et présente vos devis, plaquettes et documents commerciaux à remettre à vos clients.",
  },
  "/products/namebadges": {
    description: "Porte-badge personnalisé pour salon, congrès et événement : formats 90 x 60 mm, 90 x 55 mm, 75 x 40 mm et 60 x 40 mm. Tarif sur devis, livraison en France.",
    sentence: "Il sert de badge de salon pour identifier exposants, visiteurs et équipes d'accueil.",
  },
  "/products/flat-cut-letters": {
    description: "Lettres découpées pour enseigne de magasin ou de bureau : PVC, Dibond, plexiglas ou carton, usage extérieur possible. Tarif sur devis, configuration en ligne.",
    sentence: "Ces lettres découpées composent une enseigne de façade, de vitrine ou d'accueil au nom de votre établissement.",
  },
  "/products/fc-transfer": {
    description: "Transfert textile couleur pour apposer votre logo sur un vêtement : de 10 à 40 exemplaires par commande. Tarif sur devis, configuration en ligne.",
    sentence: "Ce transfert textile permet de reporter un logo en couleur sur vos vêtements et accessoires.",
  },
  "/products/softshell-jacket-with-hood": {
    description: "Veste softshell personnalisée à capuche avec votre logo : tailles, coloris et marquage à choisir en ligne. Tarif sur devis, livraison en France.",
  },
  "/products/bucket-hats": {
    description: "Chapeau bob personnalisé avec votre logo, zone de marquage de 50 x 50 mm. Tarif sur devis, configuration en ligne et livraison en France.",
  },
  "/categorie/textiles-accessoires/vetements": {
    description: "T-shirt personnalisé, sweat, pull, polo et veste softshell avec votre logo : vêtements à configurer en ligne. Tarif sur devis, livraison en France.",
    section: { heading: "T-shirt, sweat, pull et polo personnalisés pour votre entreprise", paragraph: "La rubrique réunit des t-shirts personnalisés, des sweats et sweats à capuche personnalisés, des pulls, des polos personnalisés et une veste softshell, dans des marques comme B&C, Gildan, Fruit of the Loom, Russell ou Stanley/Stella. Les tailles, coloris et techniques de marquage réellement proposés figurent sur chaque fiche." },
    faq: [{ q: "Proposez-vous des sweats personnalisés pour une entreprise ou une association ?", a: "Oui : sweats, sweats à capuche et sweats zippés sont proposés, à configurer taille par taille. Le marquage disponible est indiqué sur la fiche du modèle choisi et le tarif vous est communiqué sur devis." }],
  },
  "/categorie/textiles-accessoires": {
    section: { heading: "Impression textile et marquage de vêtements avec logo", paragraph: "L'impression textile regroupe ici les vêtements personnalisés (t-shirts, sweats, polos), les accessoires (casquettes, bobs, tabliers) et les transferts textiles à poser. Chaque fiche précise le marquage proposé pour le modèle." },
  },
  "/categorie/textiles-accessoires/marquage-transferts-textiles": {
    description: "Transfert textile et autocollant textile pour marquer vos vêtements avec votre logo : 2 produits à configurer en ligne. Tarif sur devis, livraison en France.",
  },
  "/categorie/etiquettes-stickers": {
    faq: [{ q: "Quelle différence entre un sticker et une étiquette ?", a: "Un sticker, ou autocollant, sert le plus souvent à décorer ou à promouvoir ; l'étiquette, souvent livrée en rouleau, identifie un produit ou un emballage. Les deux sont proposés dans cette rubrique, avec un tarif communiqué sur devis." }],
  },
  "/categorie/objets-publicitaires-cadeaux": {
    section: { heading: "Tampon, éventail et objets personnalisés à votre logo", paragraph: "Parmi les objets publicitaires proposés figurent le tampon personnalisé, l'éventail personnalisé en bambou, les mugs, stylos et carnets. Chaque fiche indique les formats de marquage et les quantités réellement disponibles." },
  },
};

type KeywordTarget = { description?: string; intro?: string[]; sections?: { heading?: string; paragraphs?: string[] }[]; faq?: { q: string; a: string }[]; jsonLd?: unknown };

/** Applique les compléments de mots-clés ; sans effet si déjà appliqués. */
export function applyKeywordCopy<T extends KeywordTarget>(byPath: Record<string, T>): number {
  let n = 0;
  for (const [path, copy] of Object.entries(KEYWORD_COPY)) {
    const page = byPath[path];
    if (!page) continue;
    if (copy.description && page.description !== copy.description) { page.description = copy.description; n++; }
    if (copy.sentence && page.intro?.length && !page.intro[0].includes(copy.sentence)) {
      page.intro = [`${page.intro[0]} ${copy.sentence}`, ...page.intro.slice(1)];
      n++;
    }
    if (copy.section && !(page.sections || []).some((s) => s.heading === copy.section!.heading)) {
      const sections = page.sections || [];
      sections.splice(Math.min(1, sections.length), 0, { heading: copy.section.heading, paragraphs: [copy.section.paragraph] });
      page.sections = sections;
      n++;
    }
    for (const item of copy.faq || []) {
      if ((page.faq || []).some((f) => f.q === item.q)) continue;
      page.faq = [...(page.faq || []), item];
      const lds = Array.isArray(page.jsonLd) ? page.jsonLd : page.jsonLd ? [page.jsonLd] : [];
      const faqLd = lds.find((x: any) => x && x["@type"] === "FAQPage") as any;
      if (faqLd && Array.isArray(faqLd.mainEntity)) faqLd.mainEntity.push({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } });
      n++;
    }
  }
  return n;
}
