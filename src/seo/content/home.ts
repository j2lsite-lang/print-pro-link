/**
 * Textes de la page d'accueil, partagés par la page React (src/pages/Index.tsx)
 * et par le HTML prégénéré servi aux robots (scripts/seo/build-pages.ts), afin
 * que Google lise exactement ce que voit le visiteur.
 */
export const HOME_TITLE = "Imprimerie en ligne & impression personnalisée | J2L Print";
export const HOME_DESCRIPTION =
  "J2L Print, votre imprimerie en ligne. Impression numérique, flyers, cartes de visite, affiches, bâches, adhésifs, objets publicitaires. Tarif sur devis, nous livrons en France.";

export const HOME_PITCH = {
  heading: "Votre imprimerie en ligne pour tous vos supports professionnels",
  text: "J2L Print accompagne les entreprises, commerces, associations et collectivités dans la création de supports imprimés, signalétiques et publicitaires. Demandez un devis personnalisé selon vos quantités, formats, finitions et délais.",
};

export const HOME_SERVICES = [
  { title: "Impression professionnelle", desc: "Cartes de visite, flyers, dépliants, affiches, brochures et supports imprimés pour entreprises, commerces, associations et collectivités. Impression soignée, finitions de qualité et accompagnement personnalisé de la demande jusqu'à la livraison.", link: "/impression-numerique" },
  { title: "Grand format & signalétique", desc: "Bâches, panneaux, adhésifs, roll-ups, kakémonos, affiches grand format et signalétique intérieure ou extérieure. Des supports visibles, résistants et adaptés à vos opérations commerciales, événements et points de vente.", link: "/grand-format" },
  { title: "PLV & supports de communication", desc: "Présentoirs, comptoirs d'accueil, stands, totems, roll-ups et supports pour salons, boutiques, événements et campagnes locales. Des solutions prêtes à valoriser votre marque sur le terrain.", link: "/supports-publicitaires" },
  { title: "Objets & textiles personnalisés", desc: "Textiles marqués, goodies, stylos, mugs, clés USB, sacs, accessoires et objets publicitaires personnalisés avec votre logo. Idéal pour communiquer, fidéliser vos clients et équiper vos équipes.", link: "/personnalisation" },
  { title: "Livraison en France", desc: "Expédition suivie en France, selon le délai indiqué pour chaque produit, avec options express. Un interlocuteur dédié vous accompagne du devis à la réception de vos supports.", link: "/livraison" },
  { title: "Vérification des fichiers", desc: "Vos fichiers sont relus avant mise en production : résolution, fonds perdus, colorimétrie CMJN. En cas d'anomalie, nous vous prévenons avant de lancer l'impression.", link: "/blog" },
];

/** Supports les plus recherchés : uniquement des pages réelles du catalogue. */
export const HOME_POPULAR = {
  heading: "Supports les plus demandés",
  text: "Banderole publicitaire, panneau publicitaire extérieur, enveloppe personnalisée, calendrier, sous-bock ou affiche : retrouvez les supports les plus recherchés par les entreprises, commerces, restaurants, associations et collectivités. Sticker, carte de visite, tampon personnalisé, éventail personnalisé, photocall ou t-shirt personnalisé complètent les demandes les plus fréquentes. Chaque produit se configure en ligne avant votre demande de devis.",
  links: [
    { label: "Banderoles et bâches publicitaires", path: "/categorie/panneaux-baches-vinyles-toiles/baches-banderoles" },
    { label: "Bâche publicitaire personnalisée", path: "/products/banners" },
    { label: "Panneau publicitaire Dibond®", path: "/products/dibond" },
    { label: "Panneau électoral", path: "/products/election-boards" },
    { label: "Affiches personnalisées", path: "/products/posters" },
    { label: "Flyers personnalisés", path: "/products/flyers" },
    { label: "Cartes de visite et enveloppes personnalisées", path: "/categorie/impression-papier/cartes-visite-enveloppes" },
    { label: "Calendriers personnalisés", path: "/categorie/impression-papier/calendriers" },
    { label: "Calendrier de l'avent personnalisé", path: "/products/basic-advent-calendar" },
    { label: "Sous-bocks publicitaires", path: "/products/beer-mats" },
    { label: "Kakémono personnalisé (L-banner, X-banner, suspendu)", path: "/categorie/publicite-interieure/kakemono" },
    { label: "Stickers et autocollants personnalisés", path: "/products/stickers" },
    { label: "Cartes de visite personnalisées", path: "/products/businesscards" },
    { label: "Tampon personnalisé", path: "/products/stamps" },
    { label: "Éventail personnalisé", path: "/products/fan" },
    { label: "Photocall personnalisé", path: "/products/telescopic-backdrops" },
    { label: "Notes adhésives repositionnables", path: "/products/sticky-notes" },
    { label: "Pochette à rabats personnalisée", path: "/products/presentation-folders" },
    { label: "T-shirts, sweats et polos personnalisés", path: "/categorie/textiles-accessoires/vetements" },
  ],
};

/** Entrées de navigation : rendent le catalogue complet et tous les thèmes accessibles en un clic depuis l'accueil. */
export const HOME_BROWSE = {
  heading: "Parcourir le catalogue",
  links: [
    { label: "Tout le catalogue", path: "/catalogue" },
    { label: "Idées par thème", path: "/themes" },
  ],
};

export const HOME_FAQ = [
  { q: "J2L Print est-elle une imprimerie en ligne ?", a: "Oui : J2L Print est une imprimerie en ligne. Vous configurez votre impression sur le site, demandez un devis, puis vos fichiers sont vérifiés avant fabrication et livraison en France." },
  { q: "Quels formats de fichiers acceptez-vous ?", a: "Nous acceptons les fichiers PDF, AI, PSD, EPS et images haute résolution (300 dpi min.)." },
  { q: "Quels sont les délais de livraison ?", a: "Le délai est affiché produit par produit lors de la configuration, avec des options express selon le support." },
  { q: "Faites-vous des devis personnalisés ?", a: "Oui, remplissez le formulaire de devis ou appelez-nous directement." },
  { q: "Comment connaître le prix d'une impression ?", a: "Configurez votre produit en ligne puis envoyez votre demande : le tarif définitif vous est communiqué sur devis, selon la configuration et la quantité choisies." },
  { q: "Mes fichiers sont-ils vérifiés avant impression ?", a: "Oui. Vos fichiers sont relus avant mise en production (résolution, fonds perdus, colorimétrie CMJN) et nous vous prévenons en cas d'anomalie." },
  { q: "Livrez-vous hors de France ?", a: "Oui, nous livrons dans toute l'Europe." },
];
