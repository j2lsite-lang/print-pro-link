// Assembles the SeoPage[] for prerendering, mixing the editorial content
// registry with live catalog/location data from the database.
import { readFileSync, existsSync } from "fs";
import { HOME_TITLE, HOME_DESCRIPTION, HOME_PITCH, HOME_SERVICES, HOME_POPULAR, HOME_BROWSE, HOME_FAQ } from "../../src/seo/content/home";
import { THEMES_TITLE, THEMES_DESCRIPTION, THEMES_H1, THEMES_INTRO, THEMES_SECTIONS, THEMES_FAQ } from "../../src/seo/content/themes-index";
import { resolve } from "path";
import type { SeoPage, LinkItem, ContentSection, ProductCard } from "../../src/seo/types";
import { CATEGORY_CONTENT, CATEGORY_SLUGS } from "../../src/seo/content/categories";
import { article } from "../../src/seo/content/fr";
import { SERVICE_CONTENT } from "../../src/seo/content/services";
import { isRemovedTheme } from "../../src/config/theme-redirects";
import {
  CITY_PROFILES, DEPT_PROFILES, CITY_OFFICIAL, DEPT_OFFICIAL, CCI_GRAND_EST,
  PRODUCT_CARDS, CATEGORY_LINKS_VARIED, SERVICE_LINKS_VARIED, J2L_ECOSYSTEM,
} from "../../src/seo/content/local";
import {
  breadcrumbLd, collectionPageLd, serviceLd, webPageLd, faqLd, productLd,
} from "../../src/seo/schema";
import { getProductSEOData, detectFamily, isAccessoryProduct } from "../../src/lib/product-seo";
import { selectRelatedProducts, type RelatedProductCandidate } from "../../src/seo/related-products";
import {
  CATEGORY_KEYWORDS, FAMILY_KEYWORDS, seedFrom, pickN, type SemanticEntry,
} from "../../src/seo/data/semantic-keywords";
import { isExcludedSku } from "../../src/config/excluded-products";
import { twinDisplayName } from "../../src/seo/data/twin-products";
import { displayProductName } from "../../src/lib/product-name";
import {
  loadProductAttributes, productAttributePhrases, productAttributeBullets,
  type ProductAttributes,
} from "./product-attributes";
import { unmappedSamplePages, SAMPLE_CATEGORIES } from "../../src/seo/unmapped-samples";
import { KEYWORD_COPY } from "../../src/seo/content/commercial-titles";
import { loadProductPrices } from "./product-prices";
import { toHostedImageUrl } from "../../src/lib/hosted-image";
import { loadGeo } from "./geo-data";
import localFacts from "../../src/seo/data/local-facts.json";
import {
  SITE_KEYWORDS, cityKeywords, deptKeywords, regionKeywords,
  categoryKeywords, subcategoryKeywords, productKeywords,
} from "./geo-keywords";
import {
  sectorBullets, eventBullets, sectorEventKeywords,
  geoSectorBullets, geoEventBullets, zoneSectorBullets, zoneEventBullets,
} from "./sector-events";
import {
  cityCopy, deptCopy, seedOf, cityArchetype, type GenCity, type GenDept, type NeighborRef,
} from "../../src/seo/content/geo-cities";
import { regionCopy, type GenRegion } from "../../src/seo/content/regions";
import {
  cityHeroIndex, deptHeroIndex, regionHeroIndex, heroAt, HERO_BANK,
} from "../../src/seo/content/hero-bank";

// Catalog CTA used on category/subcategory SEO pages. SEO pages NEVER fetch or
// embed the Print.com catalog/configurator — they only link to the existing one.
const CATALOG_CTA = { label: "Voir les produits dans le catalogue", path: "/products" };

const CATEGORY_VISUALS: Record<string, { image: string; alt: string }> = {
  "impression-papier": { image: "/seo/hero-flyers.jpg", alt: "Flyers, cartes et brochures imprimés" },
  "publicite-exterieure": { image: "/seo/hero-baches.jpg", alt: "Bâches, panneaux et supports extérieurs" },
  "publicite-interieure": { image: "/seo/hero-rollup.jpg", alt: "Roll-up et PLV pour espaces intérieurs" },
  "etiquettes-stickers": { image: "/seo/hero-autocollants.jpg", alt: "Stickers et étiquettes personnalisés" },
  "emballages-sacs": { image: "/seo/hero-emballages.jpg", alt: "Sacs et emballages personnalisés" },
  "objets-publicitaires-cadeaux": { image: "/seo/hero-objets.jpg", alt: "Objets publicitaires personnalisés" },
  "textiles-accessoires": { image: "/seo/hero-textiles.jpg", alt: "Textiles et accessoires personnalisés" },
  "panneaux-baches-vinyles-toiles": { image: "/seo/hero-panneaux.jpg", alt: "Panneaux rigides, bâches et vinyles imprimés" },
};

const FAMILY_VISUALS: Record<string, { image: string; alt: string }> = {
  flyer: { image: "/seo/hero-flyers.jpg", alt: "Flyers et dépliants imprimés" },
  affiche: { image: "/seo/hero-affiches.jpg", alt: "Affiches et posters imprimés" },
  carte: { image: "/seo/hero-cartes-visite.jpg", alt: "Cartes de visite et papeterie imprimées" },
  brochure: { image: "/seo/hero-brochures.jpg", alt: "Brochures, catalogues et magazines imprimés" },
  banner: { image: "/seo/hero-baches.jpg", alt: "Bâches et banderoles imprimées" },
  "roll-up": { image: "/seo/hero-rollup.jpg", alt: "Roll-up, kakémonos et PLV imprimés" },
  adhesif: { image: "/seo/hero-autocollants.jpg", alt: "Adhésifs, stickers et vinyles imprimés" },
  panneau: { image: "/seo/hero-panneaux.jpg", alt: "Panneaux rigides et signalétique imprimés" },
  "t-shirt": { image: "/seo/hero-textiles.jpg", alt: "Textiles personnalisés imprimés" },
  mug: { image: "/seo/hero-objets.jpg", alt: "Objets publicitaires personnalisés" },
  bottle: { image: "/seo/hero-objets.jpg", alt: "Gourdes et objets publicitaires personnalisés" },
  bag: { image: "/seo/hero-emballages.jpg", alt: "Sacs personnalisés imprimés" },
  menu: { image: "/seo/hero-brochures.jpg", alt: "Menus et supports papier imprimés" },
};

function visibleKeywords(entry?: SemanticEntry, fallback: string[] = []): string[] {
  if (!entry) return fallback.slice(0, 8);
  return [entry.primaryKeyword, ...entry.secondary, ...entry.longTail].filter(Boolean).slice(0, 8);
}

function ecosystemGroup(seed: number, n: number) {
  const links: LinkItem[] = [];
  const start = seed % J2L_ECOSYSTEM.length;
  for (let i = 0; i < Math.min(n, J2L_ECOSYSTEM.length); i++) {
    links.push(J2L_ECOSYSTEM[(start + i) % J2L_ECOSYSTEM.length]);
  }
  return { heading: "L'écosystème J2L", links };
}

/* ----------------------------------------------------------------------------
 * Semantic SEO enrichment helpers (categories + subcategories).
 * Pure editorial content derived from the semantic map. NEVER touches prices,
 * SKUs, the Print.com API or the configurator — only generates copy + links.
 * Seeded by slug so two pages of the same family stay distinct (anti-dup).
 * -------------------------------------------------------------------------- */
const cap1 = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function frList(items: string[]): string {
  const a = items.filter(Boolean);
  if (a.length <= 1) return a[0] || "";
  return `${a.slice(0, -1).join(", ")} et ${a[a.length - 1]}`;
}

/** Merge several FAQ pools, dedup by question, cap to `max`. */
function mergeFaq(pools: { q: string; a: string }[][], max: number): { q: string; a: string }[] {
  const seen = new Set<string>();
  const out: { q: string; a: string }[] = [];
  for (const pool of pools) {
    for (const f of pool || []) {
      const k = f.q.trim().toLowerCase();
      if (!f.q || !f.a || seen.has(k)) continue;
      seen.add(k);
      out.push(f);
      if (out.length >= max) return out;
    }
  }
  return out;
}

/** Build extra editorial sections for a category from its semantic universe. */
function categorySemanticSections(entry: SemanticEntry, seed: number): ContentSection[] {
  const secs: ContentSection[] = [];
  if (entry.anchors?.length) secs.push({ heading: "Familles de produits", bullets: entry.anchors.map(cap1) });
  if (entry.usages?.length) secs.push({ heading: "Usages les plus fréquents", bullets: entry.usages });
  if (entry.sectors?.length) secs.push({ heading: "Secteurs professionnels concernés", bullets: entry.sectors.map(cap1) });
  const matFin = [...(entry.materials || []), ...(entry.formats || []), ...(entry.finitions || [])];
  if (matFin.length) secs.push({ heading: "Matériaux, formats et finitions", bullets: matFin });
  const usageHint = frList(pickN(entry.usages, seed, 2).map((u) => u.toLowerCase()));
  const supportHint = frList(pickN(entry.materials.length ? entry.materials : entry.finitions, seed + 1, 2));
  secs.push({
    heading: "Guide de choix",
    paragraphs: [
      `Pour bien choisir, partez de votre usage (${usageHint}), puis du support le plus adapté (${supportHint}). ` +
      `Configurez ensuite le format, la quantité et les finitions proposés sur chaque fiche, puis demandez votre devis pour un tarif définitif.`,
    ],
  });
  return secs;
}

/** Build the full editorial section set for a subcategory. */
function subcategorySections(
  entry: SemanticEntry,
  name: string,
  seed: number,
  products: { name: string; attrs?: ProductAttributes }[],
): ContentSection[] {
  const secs: ContentSection[] = [];
  const uniq = (values: string[]) => [...new Set(values.filter(Boolean))];
  const productNames = products.map((p) => p.name);
  const attrs = products.map((p) => p.attrs).filter(Boolean) as ProductAttributes[];
  const formats = uniq(attrs.flatMap((a) => [...a.formats, ...(a.dimensions || [])])).slice(0, 12);
  const materials = uniq(attrs.flatMap((a) => a.matieres)).slice(0, 10);
  const finishes = uniq(attrs.flatMap((a) => [
    ...a.pelliculage.map((p) => `pelliculage ${p}`),
    ...a.vernis.map((v) => `vernis ${v}`),
    ...(a.dorure ? ["dorure"] : []),
    ...(a.coinsArrondis ? ["coins arrondis"] : []),
    ...(a.decoupe ? ["découpe à la forme"] : []),
    ...(a.oeillets ? ["œillets"] : []),
  ]));
  if (productNames.length) secs.push({ heading: `Produits réellement disponibles dans « ${name} »`, bullets: productNames.slice(0, 10) });
  if (entry.usages?.length && products.length) secs.push({ heading: "Usages", bullets: pickN(entry.usages, seed + 1, 4) });
  if (formats.length) secs.push({ heading: "Formats et dimensions issus des fiches produits", bullets: formats });
  if (materials.length) secs.push({ heading: "Supports et matériaux issus des fiches produits", bullets: materials });
  if (finishes.length) secs.push({ heading: "Finitions proposées selon les produits", bullets: finishes });
  if (entry.sectors?.length && products.length) secs.push({ heading: "Secteurs concernés", bullets: pickN(entry.sectors, seed + 2, 5).map(cap1) });
  const usageHint = frList(pickN(entry.usages, seed + 3, 2).map((u) => u.toLowerCase()));
  secs.push({
    heading: "Guide de choix",
    paragraphs: [products.length
      ? `Pour « ${name} », comparez les produits listés ci-dessus${usageHint ? ` selon votre usage (${usageHint})` : ""}, puis sélectionnez uniquement les options proposées sur leur fiche. Le tarif définitif vous est communiqué sur devis, selon la configuration et la quantité.`
      : `Cette sous-rubrique ne contient actuellement aucun produit public. Parcourez la catégorie parente ou le catalogue pour trouver un support disponible.`,
    ],
  });
  return secs;
}

/** Subcategory FAQ: a seeded subset of the family/category pool + 1 specific Q. */
function subcategoryFaq(entry: SemanticEntry, name: string, seed: number): { q: string; a: string }[] {
  const specific = [
    {
      q: `Peut-on commander « ${name} » en ligne ?`,
      a: `Oui. La gamme « ${name} » se prépare en ligne — format, support, finitions et quantité — puis est livrée en France, avec un tarif sur devis.`,
    },
  ];
  return mergeFaq([specific, pickN(entry.faq, seed, entry.faq.length)], 8);
}


function readEnv(): Record<string, string> {
  const env: Record<string, string> = { ...process.env } as Record<string, string>;
  const p = resolve(".env");
  if (existsSync(p)) {
    for (const line of readFileSync(p, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  return env;
}
const ENV = readEnv();
const SB = ENV.VITE_SUPABASE_URL;
const ANON = ENV.VITE_SUPABASE_PUBLISHABLE_KEY;

async function rest<T = any>(path: string): Promise<T[]> {
  if (!SB || !ANON) return [];
  const PAGE = 1000;
  const out: T[] = [];
  try {
    for (let off = 0; ; off += PAGE) {
      const sep = path.includes("?") ? "&" : "?";
      const r = await fetch(`${SB}/rest/v1/${path}${sep}limit=${PAGE}&offset=${off}`, {
        headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
      });
      if (!r.ok) break;
      const rows = (await r.json()) as T[];
      out.push(...rows);
      if (rows.length < PAGE) break;
    }
  } catch { /* keep partial */ }
  return out;
}


// City/department/region pages are now generated from the merged national
// geographic reference (src/seo/data/geography-national.json): 599 cities,
// 101 departments, 18 regions. The PRIORITY_* editorial profiles in local.ts
// still enrich the matching pages, but the page set is no longer limited to
// them.

const SERVICE_LINKS: LinkItem[] = [
  { label: "Impression numérique", path: "/impression-numerique" },
  { label: "Grand format", path: "/grand-format" },
  { label: "Supports publicitaires", path: "/supports-publicitaires" },
  { label: "Personnalisation", path: "/personnalisation" },
];

/* ── Page éditoriale dédiée « kakémono » ─────────────────────────────────────
 * Intention de recherche forte (kakemono, L-banner, X-banner, kakémono
 * suspendu) non couverte par une sous-catégorie du catalogue. La page est
 * purement éditoriale : elle renvoie vers le catalogue existant, sans jamais
 * interférer avec l'API produits ni le configurateur. */
const KAKEMONO_PARENT = "publicite-interieure";
const KAKEMONO_SLUG = "kakemono";
const KAKEMONO_PATH = `/categorie/${KAKEMONO_PARENT}/${KAKEMONO_SLUG}`;
const KAKEMONO_PRODUCT_SKUS = [
  "roller-banners",
  "x-banners",
  "cardboard-roller-banners",
  "segrollr",
  "table-roll-up-banner",
];

const KAKEMONO_FAQ = [
  {
    q: "Quelle différence entre un kakémono, un roll-up et un X-banner ?",
    a: "Le kakémono est une toile ou un film imprimé suspendu par des profilés haut et bas. Le roll-up intègre la toile dans une cassette enrouleuse posée au sol. Le X-banner est une bannière tendue sur une croisée de fibre de verre en X, très légère et repliable.",
  },
  {
    q: "Quels sont les formats de kakémono les plus courants ?",
    a: "Les formats les plus demandés sont 60 × 160 cm, 80 × 200 cm, 85 × 200 cm et 100 × 200 cm pour l'intérieur. Des formats sur mesure sont possibles en toile suspendue, notamment pour les hauteurs sous plafond importantes.",
  },
  {
    q: "Quelle résolution prévoir pour le fichier ?",
    a: "Prévoyez un fichier à l'échelle 1:1 en 100 à 150 dpi (ou à l'échelle 1:10 en 300 dpi), en CMJN, avec 3 mm de fonds perdus et les textes vectorisés. Gardez une marge basse de 10 à 15 cm : elle est souvent masquée par la cassette ou le pied.",
  },
  {
    q: "Sur quel support imprime-t-on un kakémono ?",
    a: "Le plus souvent sur toile polyester ou film polypropylène opaque pour l'intérieur, et sur bâche PVC pour les usages exposés. L'opacité évite la transparence du visuel côté verso.",
  },
  {
    q: "Un kakémono est-il réutilisable ?",
    a: "Oui. Les structures L-banner, X-banner et enrouleurs sont conçues pour être montées et démontées régulièrement, et la toile seule peut être remplacée pour changer de visuel sans racheter la structure.",
  },
  {
    q: "Comment obtenir un devis pour plusieurs kakémonos ?",
    a: "Configurez le produit en ligne pour préparer votre demande de devis, ou envoyez votre demande via le formulaire de devis en précisant le format, la quantité et le type de structure : nous revenons vers vous avec un tarif dégressif.",
  },
];

const KAKEMONO_KEYWORDS = [
  "kakemono", "kakémono personnalisé", "impression kakemono", "kakemono publicitaire",
  "l banner", "x banner", "kakemono suspendu", "kakemono 80x200", "kakemono 85x200",
  "roll up kakemono", "kakemono sur mesure", "kakemono salon", "kakemono entreprise",
  "prix kakemono", "devis kakemono",
];

function kakemonoPage(home: BreadcrumbItemLite, productCards: ProductCard[]): SeoPage {
  const parent = CATEGORY_CONTENT[KAKEMONO_PARENT];
  const crumb = [
    home,
    { name: "Catalogue", path: "/catalogue" },
    { name: parent.name, path: `/categorie/${KAKEMONO_PARENT}` },
    { name: "Kakémono", path: KAKEMONO_PATH },
  ];
  return {
    path: KAKEMONO_PATH,
    title: "Kakémono personnalisé : L-banner, X-banner, suspendu",
    description:
      "Impression de kakémonos personnalisés : L-banner, X-banner, kakémono suspendu et enrouleur. Formats 60×160 à 100×200 cm, toile opaque, tarif sur devis et livraison en France.",
    h1: "Kakémono personnalisé : L-banner, X-banner et kakémono suspendu",
    intro: [
      "Le kakémono est le support d'affichage vertical le plus utilisé en intérieur : léger, transportable et visible de loin, il structure un stand de salon, un hall d'accueil ou une opération commerciale en point de vente. Chez J2L Print, il s'imprime sur toile ou film opaque, à l'échelle 1:1, avec la structure de votre choix.",
      "Selon l'usage, trois familles cohabitent : le L-banner (structure en L, montage instantané), le X-banner (croisée en X, ultra-léger et repliable) et le kakémono suspendu, fixé par profilés haut et bas pour les grandes hauteurs. À cela s'ajoute l'enrouleur roll-up, qui protège la toile dans sa cassette entre deux événements.",
    ],
    visual: {
      image: "/seo/hero-rollup.jpg",
      imageAlt: "Kakémono personnalisé imprimé pour salon et point de vente",
      keywords: KAKEMONO_KEYWORDS.slice(0, 8),
    },
    sections: [
      {
        heading: "L-banner, X-banner, kakémono suspendu : lequel choisir ?",
        paragraphs: [
          "Le choix se fait sur trois critères : la fréquence d'utilisation, la hauteur disponible et le mode de fixation. Un support déplacé chaque semaine gagne à être protégé par une cassette ; un affichage permanent en hauteur se traite en toile suspendue.",
        ],
        bullets: [
          "L-banner : structure en L, pied stable, montage en moins d'une minute — idéal pour l'accueil et les corners éphémères.",
          "X-banner : croisée en fibre de verre, poids réduit, housse de transport — parfait pour les tournées commerciales et les salons.",
          "Kakémono suspendu : profilés haut et bas, fixation par câbles ou crochets — adapté aux halls, vitrines et grandes hauteurs.",
          "Enrouleur (roll-up) : toile rangée dans sa base, visuel protégé, changement de toile possible sans changer la structure.",
        ],
      },
      {
        heading: "Formats et supports d'impression",
        paragraphs: [
          "Les formats standards couvrent la majorité des besoins : 60 × 160 cm pour un espace réduit, 80 × 200 ou 85 × 200 cm en format passe-partout de salon, 100 × 200 cm pour un impact maximal. Le sur-mesure reste possible en toile suspendue.",
          "L'impression se fait en général sur toile polyester ou film polypropylène opaque de 200 à 510 g/m², choisis pour leur tenue à plat et l'absence de transparence. Pour un usage exposé ou semi-extérieur, la bâche PVC prend le relais.",
        ],
        bullets: [
          "Formats courants : 60 × 160, 80 × 200, 85 × 200, 100 × 200 cm",
          "Toile polyester ou film opaque pour l'intérieur, bâche PVC pour les usages exposés",
          "Impression quadri recto, finition anti-reflet possible selon le support",
          "Ourlets, œillets ou profilés selon le mode d'accroche",
        ],
      },
      {
        heading: "Préparer son fichier d'impression",
        paragraphs: [
          "Un kakémono se lit debout, à deux ou trois mètres : le message principal doit se situer dans le tiers supérieur, au-dessus de 120 cm du sol. Placez le logo en haut, l'appel à l'action en bas, et évitez les textes trop proches des bords.",
        ],
        bullets: [
          "PDF CMJN, échelle 1:1 en 100–150 dpi (ou 1:10 en 300 dpi)",
          "3 mm de fonds perdus, textes vectorisés, images liées incorporées",
          "Zone basse de 10 à 15 cm réservée à la cassette ou au pied",
          "Contraste fort entre le texte et le fond pour la lecture à distance",
        ],
      },
      {
        heading: "Usages professionnels",
        bullets: [
          "Salons, congrès et forums : signalétique de stand et présentation d'offre",
          "Points de vente : mise en avant d'une promotion, d'une nouveauté ou d'un service",
          "Halls d'accueil et espaces d'attente : présentation d'entreprise et valeurs",
          "Événements sportifs et associatifs : affichage des partenaires",
          "Agences, cabinets et showrooms : orientation des visiteurs et affichage tarifaire",
        ],
      },
    ],
    productGrid: {
      heading: "Configurer votre kakémono en ligne",
      intro: "Choisissez le format, le support et la quantité sur l'une de ces véritables fiches produits : le tarif définitif vous est communiqué sur devis.",
      cards: productCards,
    },
    cta: CATALOG_CTA,
    faq: KAKEMONO_FAQ,
    internalLinks: [
      {
        heading: "Catégorie",
        links: [{ label: parent.name, path: `/categorie/${KAKEMONO_PARENT}` }],
      },
      {
        heading: "Supports proches",
        links: [
          { label: "Roll-ups & enrouleurs", path: `/categorie/${KAKEMONO_PARENT}/roll-ups` },
          { label: "Stands & matériel d'expo", path: `/categorie/${KAKEMONO_PARENT}/stands-materiel-expo` },
          { label: "Présentoirs & matériel PLV", path: `/categorie/${KAKEMONO_PARENT}/presentoirs-materiel-plv` },
          { label: "Panneaux, bâches, vinyles et toiles", path: "/categorie/panneaux-baches-vinyles-toiles" },
          { label: "Publicité extérieure", path: "/categorie/publicite-exterieure" },
        ],
      },
      { heading: "Nos services", links: SERVICE_LINKS },
      {
        heading: "Passer à l'action",
        links: [
          { label: "Demander un devis kakémono", path: "/#devis" },
          { label: "Voir tout le catalogue", path: "/catalogue" },
        ],
      },
    ],
    jsonLd: [
      breadcrumbLd(crumb),
      webPageLd({
        name: "Kakémono personnalisé : L-banner, X-banner et kakémono suspendu",
        description:
          "Guide et impression de kakémonos personnalisés : structures L-banner, X-banner, suspendu et enrouleur, formats standards et sur mesure.",
        path: KAKEMONO_PATH,
      }),
      faqLd(KAKEMONO_FAQ),
    ],
    breadcrumb: crumb,
    keywords: KAKEMONO_KEYWORDS,
  };
}

/** Cartes illustrées par sous-rubrique ; le reste est lié en texte. */
const SUB_GRID_LIMIT = 60;

export async function buildAllPages(productContent: Record<string, SeoPage> = {}): Promise<SeoPage[]> {
  const geo = loadGeo();
  const cats = await rest<{ id: string; slug: string; name: string; parent_id: string | null }>(
    "product_categories?select=id,slug,name,parent_id",
  );
  const childrenOf = new Map<string, typeof cats>();
  for (const c of cats) if (c.parent_id) {
    if (!childrenOf.has(c.parent_id)) childrenOf.set(c.parent_id, []);
    childrenOf.get(c.parent_id)!.push(c);
  }
  // Count subcategory NAME occurrences across the whole tree so we can make
  // colliding H1s unique (e.g. "Panneaux & accessoires" exists in 3 parents).
  const subNameCount = new Map<string, number>();
  for (const c of cats) if (c.parent_id) {
    const k = c.name.trim().toLowerCase();
    subNameCount.set(k, (subNameCount.get(k) || 0) + 1);
  }

  // ── Vrais produits par catégorie / sous-catégorie ─────────────────────
  // Les pages catégorie et sous-catégorie ne liaient AUCUNE fiche produit
  // (bloc générique identique sur 57 pages). On construit ici la liste réelle
  // des SKU publics par catégorie afin de créer un maillage descendant.
  const catalogLite = await fetchCatalogProducts().catch(() => new Map());
  // Existing local specifications only: this loader performs no supplier call.
  const attrMapForCategories = await loadProductAttributes([...catalogLite.keys()], SB, ANON);
  const mappingsLite = await rest<{ sku: string; category_id: string }>(
    "product_category_mappings?select=sku,category_id",
  ).catch(() => []);
  const skusByCatId = new Map<string, string[]>();
  for (const m of mappingsLite) {
    if (!m?.sku || !m?.category_id) continue;
    if (!catalogLite.has(m.sku) || isExcludedSku(m.sku)) continue;
    if (!skusByCatId.has(m.category_id)) skusByCatId.set(m.category_id, []);
    const arr = skusByCatId.get(m.category_id)!;
    if (!arr.includes(m.sku)) arr.push(m.sku);
  }
  for (const arr of skusByCatId.values()) arr.sort();
  /** Cartes produit RÉELLES (liens /products/<sku>) pour une liste de SKU. */
  const realProductCards = (skus: string[], limit: number, _seed: number) => {
    return skus.slice(0, limit).map((sku) => {
      const label = twinDisplayName(sku, catalogLite.get(sku)?.name || sku);
      const source = productContent[`/products/${sku}`];
      const factualIntro = source?.intro?.[0];
      // Fiches dotées d'un complément de mots-clés : la carte reprend la même
      // description que la fiche, pour que liste et fiche disent la même chose.
      const keywordDescription = KEYWORD_COPY[`/products/${sku}`]?.description;
      return {
        label,
        description: keywordDescription
          ? keywordDescription
          : factualIntro
          ? truncate(factualIntro, 220)
          : `${label} : consultez les caractéristiques et les options réellement proposées sur sa fiche produit.`,
        icon: "FileText",
        path: `/products/${sku}`,
      };
    });
  };


  const pages: SeoPage[] = [];
  const home: BreadcrumbItemLite = { name: "Accueil", path: "/" };

  // ── Homepage ──
  pages.push({
    path: "/",
    // Must match the runtime homepage (src/pages/Index.tsx useSEO + H1) so the
    // prerendered head/H1 is identical to what React renders — no divergence.
    title: HOME_TITLE,
    description: HOME_DESCRIPTION,
    h1: "J2L Print — Votre imprimerie en ligne",
    intro: [
      "J2L Print imprime tous vos supports de communication et vous livre en France. Configurez votre produit en ligne, validez votre fichier, recevez votre commande.",
    ],
    breadcrumb: [home],
    // Mêmes textes que la page visible (src/seo/content/home.ts).
    sections: [
      { heading: HOME_PITCH.heading, paragraphs: [HOME_PITCH.text] },
      { heading: "Nos services", bullets: HOME_SERVICES.map((s) => `${s.title} : ${s.desc}`) },
      { heading: HOME_POPULAR.heading, paragraphs: [HOME_POPULAR.text] },
    ],
    faq: HOME_FAQ,
    internalLinks: [
      { heading: "Nos univers", links: CATEGORY_SLUGS.map((s) => ({ label: CATEGORY_CONTENT[s].name, path: `/categorie/${s}` })) },
      { heading: "Nos services", links: SERVICE_LINKS },
      { heading: "Supports à la une", links: HOME_POPULAR.links },
      { heading: HOME_BROWSE.heading, links: HOME_BROWSE.links },
    ],
    // Organization JSON-LD lives once in the static index.html shell (sitewide);
    // don't re-emit it here or the homepage would carry a duplicate.
    jsonLd: [],
    keywords: SITE_KEYWORDS,
  });

  // ── Catalogue ──
  const topCats = cats.filter((c) => !c.parent_id);
  pages.push({
    path: "/catalogue",
    title: "Catalogue d'impression et supports de communication",
    description:
      "Découvrez tout le catalogue J2L Print : impression papier, signalétique, étiquettes, textiles, objets publicitaires et grand format, livrés en France.",
    h1: "Catalogue J2L Print",
    intro: [
      "Parcourez l'ensemble de nos univers d'impression. Du flyer à la bâche grand format, chaque produit se configure en ligne avec ses formats, matières et finitions.",
    ],
    breadcrumb: [home, { name: "Catalogue", path: "/catalogue" }],
    visual: {
      image: "/seo/hero-atelier.jpg",
      imageAlt: "Supports d'impression personnalisés J2L Print",
      keywords: SITE_KEYWORDS.slice(0, 8),
    },
    productGrid: {
      heading: "Supports les plus demandés",
      intro: "Un aperçu des produits les plus commandés. Cliquez pour configurer le vôtre.",
      cards: PRODUCT_CARDS,
    },
    internalLinks: [
      { heading: "Catégories", links: CATEGORY_SLUGS.map((s) => ({ label: CATEGORY_CONTENT[s].name, path: `/categorie/${s}` })) },
      ecosystemGroup(seedFrom("catalogue"), 2),
    ],
    jsonLd: [
      breadcrumbLd([home, { name: "Catalogue", path: "/catalogue" }]),
      collectionPageLd({
        name: "Catalogue J2L Print",
        description: "Tous les univers d'impression et supports de communication.",
        path: "/catalogue",
        items: topCats.map((c) => ({ name: c.name, path: `/categorie/${c.slug}` })),
      }),
    ],
    ogType: "website",
    keywords: SITE_KEYWORDS,
  });

  // ── 8 categories ──
  for (const slug of CATEGORY_SLUGS) {
    const content = CATEGORY_CONTENT[slug];
    const entry = CATEGORY_KEYWORDS[slug];
    const catSeed = seedFrom(slug);
    const cat = cats.find((c) => c.slug === slug && !c.parent_id);
    const subs = (cat && childrenOf.get(cat.id)) || [];
    const crumb = [home, { name: "Catalogue", path: "/catalogue" }, { name: content.name, path: `/categorie/${slug}` }];
    const subLinks: LinkItem[] = subs.map((s) => ({ label: s.name, path: `/categorie/${slug}/${s.slug}` }));
    // Page éditoriale dédiée (hors arborescence catalogue) : kakémono.
    if (slug === KAKEMONO_PARENT) {
      subLinks.unshift({ label: "Kakémono (L-banner, X-banner, suspendu)", path: KAKEMONO_PATH });
    }
    // Complementary universes from the semantic map (always valid category links).
    const complementaryCats: LinkItem[] = entry
      ? entry.complementary.filter((s) => CATEGORY_CONTENT[s] && s !== slug)
          .map((s) => ({ label: CATEGORY_CONTENT[s].name, path: `/categorie/${s}` }))
      : [];

    // Enrich existing content WITHOUT changing the URL: append semantic sections
    // and extend the FAQ to 6–10 entries (deduped). Fully seeded for variety.
    const sections = entry ? [...content.sections, ...categorySemanticSections(entry, catSeed)] : content.sections;
    const faq = entry ? mergeFaq([content.faq, entry.faq], 10) : content.faq;

    pages.push({
      path: `/categorie/${slug}`,
      title: fitTitle(content.name, [`${content.name} sur mesure : prix et devis en ligne`, content.title, `${content.name} en ligne`], 60),
      description: catMetaDescription(content.name, content.description, subs.map((x) => x.name)),
      h1: content.h1,
      intro: content.intro,
      breadcrumb: crumb,
      visual: CATEGORY_VISUALS[slug] ? {
        image: CATEGORY_VISUALS[slug].image,
        imageAlt: CATEGORY_VISUALS[slug].alt,
        keywords: visibleKeywords(entry),
      } : undefined,
      sections,
      productGrid: (() => {
        // Vrais produits de l'univers : round-robin entre sous-catégories pour
        // couvrir toute la catégorie plutôt qu'une seule branche.
        const buckets = subs.map((s) => skusByCatId.get(s.id) || []);
        const own = skusByCatId.get(cat?.id || "") || [];
        const picked: string[] = [...own];
        for (let i = 0; picked.length < 12 && buckets.some((b) => b[i]); i++) {
          for (const b of buckets) {
            if (b[i] && !picked.includes(b[i])) picked.push(b[i]);
            if (picked.length >= 12) break;
          }
        }
        const cards = realProductCards(picked, 12, catSeed);
        return cards.length >= 1
          ? {
              heading: `Produits ${content.name.toLowerCase()} à configurer`,
              intro: "Une sélection de produits réellement disponibles dans cet univers. Chaque carte reprend les informations propres à sa fiche.",
              cards,
            }
          : undefined;
      })(),

      faq,
      cta: CATALOG_CTA,
      internalLinks: [
        ...(subLinks.length ? [{ heading: "Sous-catégories", links: subLinks }] : []),
        ...(complementaryCats.length ? [{ heading: "Univers complémentaires", links: complementaryCats }] : []),
        { heading: "Nos services", links: SERVICE_LINKS },
        ecosystemGroup(catSeed, 2),
      ],
      jsonLd: [
        breadcrumbLd(crumb),
        collectionPageLd({
          name: content.name,
          description: content.description,
          path: `/categorie/${slug}`,
          items: subs.map((s) => ({ name: s.name, path: `/categorie/${slug}/${s.slug}` })),
        }),
        faqLd(faq),
      ],
      ...(entry ? { keywords: categoryKeywords(entry) } : {}),
    });

    // ── Subcategories: rich editorial text + internal links + a button toward
    //    the existing catalog. They never fetch, embed, rebuild or intercept the
    //    Print.com catalog/configurator — they only link to /products.
    subs.forEach((sub, si) => {
      const subCrumb = [...crumb, { name: sub.name, path: `/categorie/${slug}/${sub.slug}` }];
      // Prefer a precise product-family universe detected from the sub name;
      // fall back to the parent category universe.
      const famKey = detectFamily(sub.name);
      const subEntry: SemanticEntry = (famKey && FAMILY_KEYWORDS[famKey]) || entry || CATEGORY_KEYWORDS[slug];
      const subSeed = seedFrom(sub.slug);
      const subSkus = skusByCatId.get(sub.id) || [];
      // Au-delà des 60 cartes, les fiches dont cette sous-rubrique est le parent
      // direct (fil d'Ariane) restent liées en texte : aucune fiche ne dépend
      // d'un produit voisin pour être atteinte depuis sa propre rubrique.
      const subPath = `/categorie/${slug}/${sub.slug}`;
      const overflowLinks: LinkItem[] = subSkus.slice(SUB_GRID_LIMIT)
        .filter((sku) => productContent[`/products/${sku}`]?.breadcrumb.slice(-2)[0]?.path === subPath)
        .map((sku) => ({ label: twinDisplayName(sku, catalogLite.get(sku)?.name || sku), path: `/products/${sku}` }));
      const subProducts = subSkus.map((sku) => ({
        name: twinDisplayName(sku, catalogLite.get(sku)?.name || sku),
        attrs: attrMapForCategories.get(sku),
      }));
      const examples = frList(subProducts.slice(0, 3).map((p) => p.name));
      const angles = [
        `La sous-rubrique « ${sub.name} » compte ${subSkus.length} produit${subSkus.length > 1 ? "s" : ""} réellement rattaché${subSkus.length > 1 ? "s" : ""} à l'univers ${content.name}${examples ? `, dont ${examples}` : ""}. Consultez chaque fiche pour connaître ses options avant de demander votre devis.`,
        `Pour vos besoins en « ${sub.name} », comparez les références disponibles${examples ? ` — notamment ${examples}` : ""}. Formats, supports et finitions sont ceux réellement proposés sur chaque fiche produit.`,
        `La rubrique « ${sub.name} » regroupe des produits ${content.name.toLowerCase()} pour des usages tels que ${frList(pickN(subEntry.usages, subSeed, 2).map((u) => u.toLowerCase()))}. Les caractéristiques ci-dessous proviennent des fiches du catalogue.`,
      ];
      const near = subLinks.filter((l) => !l.path.endsWith(`/${sub.slug}`)).slice(0, 6);
      const subSecs = subcategorySections(subEntry, sub.name, subSeed, subProducts);
      const subFaq = subcategoryFaq(subEntry, sub.name, subSeed);
      const subVisual = (famKey && FAMILY_VISUALS[famKey]) || CATEGORY_VISUALS[slug];
      // Make H1 unique when the same subcategory name exists under several
      // parent categories (append the parent universe — real, factual context).
      const subH1 = (subNameCount.get(sub.name.trim().toLowerCase()) || 0) > 1
        ? `${sub.name} — ${content.name}`
        : sub.name;
      pages.push({
        path: `/categorie/${slug}/${sub.slug}`,
        title: fitTitle(sub.name, [
          `${sub.name} : impression en ligne – ${content.name}`,
          `${sub.name} : impression et devis en ligne`,
          `${sub.name} – ${content.name}`,
          `${sub.name} en ligne`,
        ], 60),
        description: subMetaDescription(sub.name, content.name, subSkus.map((k) => displayProductName(k, catalogLite.get(k)?.name, null))),
        h1: subH1,
        intro: [subSkus.length ? angles[si % angles.length] : `La sous-rubrique « ${sub.name} » ne contient actuellement aucun produit public. Parcourez l'univers ${content.name} ou le catalogue pour consulter les références disponibles.`],
        breadcrumb: subCrumb,
        visual: subVisual ? {
          image: subVisual.image,
          imageAlt: `${subVisual.alt} — ${sub.name}`,
          keywords: visibleKeywords(subEntry, subcategoryKeywords(subEntry, sub.name, subSeed)),
        } : undefined,
        sections: subSecs,
        productGrid: (() => {
          // Toutes les fiches de la sous-catégorie (aucune fiche orpheline),
          // et grille affichée dès 1 produit réel rattaché.
          const cards = realProductCards(subSkus, SUB_GRID_LIMIT, subSeed);
          return cards.length >= 1
            ? {
                heading: `Produits disponibles dans « ${sub.name} »`,
                intro: "Chaque carte décrit la référence concernée ; sa fiche indique les options réellement disponibles avant votre demande de devis.",
                cards,
              }
            : undefined;
        })(),

        cta: CATALOG_CTA,
        faq: subFaq,
        internalLinks: [
          ...(overflowLinks.length ? [{ heading: `Autres produits « ${sub.name} »`, links: overflowLinks }] : []),
          { heading: "Catégorie", links: [{ label: content.name, path: `/categorie/${slug}` }] },
          ...(near.length ? [{ heading: "Sous-catégories proches", links: near }] : []),
          { heading: "Nos services", links: SERVICE_LINKS },
          ecosystemGroup(subSeed, 1),
        ],
        jsonLd: [
          breadcrumbLd(subCrumb),
          webPageLd({
            name: sub.name,
            description: `${sub.name} dans ${content.name}.`,
            path: `/categorie/${slug}/${sub.slug}`,
          }),
          faqLd(subFaq),
        ],
        keywords: subcategoryKeywords(subEntry, sub.name, subSeed),
      });
    });
  }

  // ── Page éditoriale dédiée « kakémono » (hors arborescence catalogue) ──
  const kakemonoCards = realProductCards(
    KAKEMONO_PRODUCT_SKUS.filter((sku) => catalogLite.has(sku) && !isExcludedSku(sku)),
    KAKEMONO_PRODUCT_SKUS.length,
    seedFrom(KAKEMONO_SLUG),
  );
  pages.push(kakemonoPage(home, kakemonoCards));

  pages.push(...buildGeographicPages());
  // Maps also supply the global metadata uniqueness guard below.
  const cityBySlug = new Map(geo.cities.map((c) => [c.slug, c]));
  const deptBySlug = new Map(geo.departments.map((d) => [d.slug, d]));

  // ── Service landing pages (4) ──
  // Mirror the published React routes so the prerendered HTML carries the
  // exact title/description/H1, a self-referencing canonical, real content,
  // a visible breadcrumb, internal links and WebPage + BreadcrumbList +
  // Service JSON-LD.
  for (const svc of SERVICE_CONTENT) {
    const path = `/${svc.slug}`;
    const crumb = [home, { name: svc.name, path }];
    const otherServices: LinkItem[] = SERVICE_CONTENT
      .filter((s) => s.slug !== svc.slug)
      .map((s) => ({ label: s.name, path: `/${s.slug}` }));
    pages.push({
      path,
      title: fitTitle(svc.name, [svc.title, `${svc.name} en ligne | J2L Print`], 60),
      description: svc.description,
      h1: svc.h1,
      intro: svc.intro,
      breadcrumb: crumb,
      sections: [
        { heading: svc.solutionsHeading, bullets: svc.solutions },
        ...(svc.closing ? [{ heading: "Bon à savoir", paragraphs: svc.closing }] : []),
      ],
      faq: svc.faq,
      internalLinks: [
        { heading: "Nos univers", links: CATEGORY_SLUGS.slice(0, 6).map((s) => ({ label: CATEGORY_CONTENT[s].name, path: `/categorie/${s}` })) },
        { heading: "Nos autres services", links: otherServices },
        { heading: "Catalogue", links: [{ label: "Voir tout le catalogue", path: "/catalogue" }] },
      ],
      jsonLd: [
        breadcrumbLd(crumb),
        webPageLd({ name: svc.h1, description: svc.description, path }),
        serviceLd({ name: svc.h1, description: svc.description, areaServed: "France" }),
        ...(svc.faq && svc.faq.length ? [faqLd(svc.faq)] : []),
      ],
      ogType: "website",
    });
  }

  // ── Garde d'unicité globale ───────────────────────────────────────────
  // Garantit que chaque page a un title, une meta description et une intro
  // uniques, même pour les territoires/villes jumeaux qui partagent un même
  // nom de base (Martinique dépt/région, Saint-Paul/Saint-Pierre Réunion,
  // sous-catégories homonymes…). On ne réécrit que les pages réellement en
  // collision, avec un discriminant local et naturel.
  const uniqCtx = (p: SeoPage): string => {
    const s = p.path.split("/").filter(Boolean);
    if (s[0] === "ville") {
      const c = cityBySlug.get(s[1]);
      if (c && c.postalCodes.length) return `(${c.postalCodes.join(", ")})`;
      if (c) return `(${c.departmentName})`;
    }
    if (s[0] === "departement") {
      const d = deptBySlug.get(s[1]);
      if (d) return `(département ${d.code})`;
    }
    if (s[0] === "region") return "(région)";
    if (s[0] === "categorie" && s.length === 3) {
      const parent = p.breadcrumb?.[p.breadcrumb.length - 2]?.name;
      if (parent) return `(${parent})`;
    }
    return "";
  };
  const stampField = (field: "title" | "description") => {
    const groups = new Map<string, SeoPage[]>();
    for (const p of pages) {
      const k = (p[field] || "").trim().toLowerCase();
      if (!k) continue;
      const g = groups.get(k);
      if (g) g.push(p); else groups.set(k, [p]);
    }
    for (const grp of groups.values()) {
      if (grp.length < 2) continue;
      for (const p of grp) {
        const c = uniqCtx(p);
        if (c && !p[field].includes(c)) p[field] = `${p[field]} ${c}`;
      }
    }
  };
  stampField("title");
  stampField("description");
  // Intro (tableau de paragraphes) : différencie les pages dont le contenu
  // visible serveur serait identique en ajoutant une phrase de contexte local.
  const introGroups = new Map<string, SeoPage[]>();
  for (const p of pages) {
    const k = (p.intro || []).join(" ").trim().toLowerCase();
    if (!k) continue;
    const g = introGroups.get(k);
    if (g) g.push(p); else introGroups.set(k, [p]);
  }
  for (const grp of introGroups.values()) {
    if (grp.length < 2) continue;
    for (const p of grp) {
      const bc = p.breadcrumb || [];
      const self = bc[bc.length - 1]?.name;
      const parent = bc[bc.length - 2]?.name;
      if (self && parent) {
        p.intro = [...(p.intro || []), `Retrouvez « ${self} » au sein de notre univers ${parent}, avec configuration en ligne et devis personnalisé.`];
      }
    }
  }

  // Dernier garde-fou SERP : meta description <= 158 caractères, coupée sur une
  // phrase complète (jamais en plein mot) et sans jamais créer de doublon.
  // Known active Print.com sample sheets previously omitted for lack of mappings.
  for (const [sku, category] of Object.entries(SAMPLE_CATEGORIES)) {
    const product = productContent[`/products/${sku}`];
    const parent = pages.find(p => p.path === category);
    if (product && parent) {
      let group = parent.internalLinks?.find(g => g.heading === "Échantillons du catalogue");
      if (!group) { group = { heading: "Échantillons du catalogue", links: [] }; (parent.internalLinks ||= []).push(group); }
      group.links.push({ label: product.h1, path: product.path });
      if (category.endsWith("/lookbooks")) {
        parent.intro = ["Consultez les lookbooks et échantillons actifs du catalogue Print.com pour préparer votre choix de support. Ouvrez une fiche pour voir les options disponibles et demander votre devis."];
        parent.sections = [{ heading: "Guide de choix", paragraphs: ["Consultez les références d'échantillons ci-dessus pour comparer les supports. Les options proposées et le prix disponible sont ceux du configurateur Print.com ; ajoutez votre sélection au panier de devis pour être recontacté par J2L Print."] }];
        parent.faq = [];
        parent.jsonLd = parent.jsonLd.filter(block => block["@type"] !== "FAQPage");
      }
    }
  }
  const seenDesc = new Set(pages.map((p) => p.description));
  for (const p of pages) {
    if (p.description.length <= 158) continue;
    const short = truncate(p.description, 158);
    if (short.length >= 90 && !seenDesc.has(short)) {
      seenDesc.delete(p.description);
      seenDesc.add(short);
      p.description = short;
    }
  }
  // Repli : si la coupe sur phrase n'a pas suffi (doublon ou trop courte), on
  // coupe proprement sur un mot pour rester <= 158 caractères.
  for (const p of pages) {
    if (p.description.length <= 158) continue;
    let short = p.description.slice(0, 157).replace(/[\s,;:–-]+\S*$/, "");
    if (seenDesc.has(short)) short = `${short.slice(0, 150).replace(/[\s,;:–-]+\S*$/, "")}…`;
    seenDesc.add(short);
    p.description = short;
  }

  // Garde-fou SERP titles : <= 60 caractères, en conservant le suffixe de
  // marque et le discriminant d'unicité éventuel ajouté plus haut.
  const seenTitle = new Set<string>();
  for (const p of pages) {
    if (p.title.length > 60) {
      const ctx = p.title.match(/\(([^()]*)\)\s*$/)?.[0] || "";
      const base = (ctx ? p.title.slice(0, p.title.length - ctx.length) : p.title).trim();
      const head = base.split("|")[0].trim();
      const room = 60 - (ctx ? ctx.length + 1 : 0) - " | J2L Print".length;
      const cut = head.length > room ? head.slice(0, Math.max(12, room)).replace(/[\s,;:–-]+\S*$/, "") : head;
      p.title = `${cut} | J2L Print${ctx ? ` ${ctx}` : ""}`.trim();
    }
    // Ne jamais recréer de doublon après raccourcissement.
    if (seenTitle.has(p.title)) {
      const bc = p.breadcrumb || [];
      const parent = bc[bc.length - 2]?.name;
      if (parent) p.title = `${p.title} – ${parent}`;
    }
    seenTitle.add(p.title);
  }


  return pages;
}





/* ----------------------------------------------------------------------------
 * Product detail pages (/products/:sku)
 * ----------------------------------------------------------------------------
 * Prerenders a real, crawler-readable HTML file for every PUBLIC product so the
 * Cloudflare worker can serve /products/<sku>/index.html in 200 with the right
 * <title>, canonical, <h1> and content — never the SPA homepage fallback.
 *
 * IMPORTANT — this NEVER touches prices, the Print.com API contract or the
 * runtime configurator. It only emits editorial SEO metadata + content. The
 * live React route (ProductDetail) still fetches the catalog/price/configurator
 * client-side and replaces this prerendered shell on hydration.
 */

interface CatalogProductLite {
  sku: string;
  name: string;
  thumbnailUrl?: string | null;
  /** Real supplier "updatedAt" (ISO) — drives sitemap <lastmod>. */
  updatedAt?: string | null;
}

function cmsAssetUrl(assetId: string | undefined, assets: Record<string, any> | undefined): string | null {
  if (!assetId || !assets?.[assetId]?.file) return null;
  return toHostedImageUrl(`https:${assets[assetId].file}`, SB || "");
}

async function proxyCall(action: string, params: Record<string, string> = {}): Promise<any> {
  if (!SB || !ANON) return null;
  try {
    const qs = new URLSearchParams({ action, ...params }).toString();
    const r = await fetch(`${SB}/functions/v1/printcom-proxy?${qs}`, {
      headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, "Content-Type": "application/json" },
    });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

/** Build the merged catalog (Print.com list + CMS) — mirror of the runtime
 *  getCatalogProducts(), but pure Node and defensive (never throws). */
async function fetchCatalogProducts(): Promise<Map<string, CatalogProductLite>> {
  const [apiProducts, cms] = await Promise.all([
    proxyCall("list-products", { lang: "fr-FR" }),
    proxyCall("get-cms"),
  ]);
  const assets = cms?.asset as Record<string, any> | undefined;
  const cmsProducts = cms?.product as Record<string, any> | undefined;
  const merged = new Map<string, CatalogProductLite>();

  for (const p of Array.isArray(apiProducts) ? apiProducts : []) {
    const sku = p?.sku;
    if (!sku) continue;
    if (p?.active === false) continue;
    const cmsProduct = cmsProducts
      ? (Object.values(cmsProducts).find((it: any) => it?.sku === sku) as any)
      : null;
    const thumbnailUrl =
      toHostedImageUrl(p?.thumbnailUrl || p?.thumbnail_url, SB || "") || cmsAssetUrl(cmsProduct?.image?.id || cmsProduct?.icon?.id, assets);
    merged.set(sku, {
      sku,
      name: displayProductName(sku, p?.titleSingle || p?.name, cmsProduct?.productName),
      thumbnailUrl,
      updatedAt: p?.updatedAt || p?.createdAt || null,
    });
  }

  for (const cmsProduct of Object.values(cmsProducts || {})) {
    const sku = (cmsProduct as any)?.sku;
    if (!sku) continue;
    const thumbnailUrl = cmsAssetUrl((cmsProduct as any)?.image?.id || (cmsProduct as any)?.icon?.id, assets);
    if (merged.has(sku)) {
      const existing = merged.get(sku)!;
      if (!existing.thumbnailUrl && thumbnailUrl) existing.thumbnailUrl = thumbnailUrl;
      continue;
    }
    merged.set(sku, {
      sku,
      name: displayProductName(sku, null, (cmsProduct as any)?.productName),
      thumbnailUrl,
      updatedAt: null,
    });
  }
  return merged;
}

/* --------------------------------------------------------------------------
 * Produit sans famille sémantique détectée : l'intro et le bloc « à quoi sert »
 * sont construits UNIQUEMENT à partir des données réelles du SKU (nom catalogue
 * Print.com, univers réel, formats / matières / finitions / quantités réellement
 * proposés par le configurateur). Aucune caractéristique inventée : si l'API ne
 * renvoie rien, la phrase correspondante n'est pas écrite.
 * ------------------------------------------------------------------------ */
const UNIVERSE_LABEL: Record<string, string> = {
  "impression-papier": "impression papier",
  "publicite-exterieure": "publicité extérieure",
  "publicite-interieure": "publicité intérieure",
  "etiquettes-stickers": "étiquettes & stickers",
  "emballages-sacs": "emballages & sacs",
  "objets-publicitaires-cadeaux": "objets publicitaires & cadeaux",
  "textiles-accessoires": "textiles & accessoires",
  "panneaux-baches-vinyles-toiles": "panneaux, bâches, vinyles & toiles",
};

function realSpecBits(attrs?: ProductAttributes): string[] {
  if (!attrs) return [];
  const bits: string[] = [];
  if (attrs.formats.length) bits.push(`${attrs.formats.length > 1 ? "formats" : "format"} ${attrs.formats.slice(0, 3).join(", ")}`);
  if (attrs.dimensions?.length && !attrs.formats.length) bits.push(`dimensions ${attrs.dimensions.slice(0, 3).join(", ")}`);
  if (attrs.matieres.length) bits.push(`support ${attrs.matieres.slice(0, 3).map((m) => m.toLowerCase()).join(", ")}`);
  if (attrs.faces.length) bits.push(`impression ${attrs.faces.join(" ou ")}`);
  const fin: string[] = [];
  for (const p of attrs.pelliculage) fin.push(`pelliculage ${p}`);
  if (attrs.vernis.length) fin.push("vernis sélectif");
  if (attrs.dorure) fin.push("dorure");
  if (attrs.coinsArrondis) fin.push("coins arrondis");
  if (attrs.decoupe) fin.push("découpe à la forme");
  if (attrs.oeillets) fin.push("œillets");
  if (fin.length) bits.push(`finitions ${fin.slice(0, 3).join(", ")}`);
  return bits;
}

function realIntro(name: string, attrs: ProductAttributes | undefined, universe: string, seed: number): string {
  const uni = UNIVERSE_LABEL[universe];
  const bits = realSpecBits(attrs);
  const s = Math.abs(seed);
  const heads = [
    `${name} fait partie de notre gamme${uni ? ` ${uni}` : ""} et se configure directement en ligne.`,
    `Configurez ${name.toLowerCase()} en ligne${uni ? `, dans notre univers ${uni}` : ""} et demandez votre devis personnalisé.`,
    `${name}${uni ? `, référence de notre univers ${uni},` : ""} se personnalise en ligne : demandez votre devis personnalisé.`,
    `Configurez ${name.toLowerCase()} en ligne${uni ? ` parmi notre offre ${uni}` : ""} et demandez votre devis.`,
  ];
  const spec = bits.length ? ` Options réellement disponibles pour cette référence : ${frList(bits)}.` : "";
  const qty = attrs?.quantities?.length
    ? ` Quantités proposées par le configurateur : de ${attrs.quantities[0]} à ${attrs.quantities[attrs.quantities.length - 1]} exemplaires.`
    : "";
  return `${heads[s % heads.length]}${spec}${qty} Tarif sur devis et livraison en France.`;
}

function realUseCases(name: string, attrs: ProductAttributes | undefined, universe: string, seed: number): string {
  const uni = UNIVERSE_LABEL[universe];
  const s = Math.abs(seed >> 3);
  const heads = [
    `${name} s'utilise dans le cadre de votre communication${uni ? ` ${uni}` : ""}.`,
    `Les professionnels commandent ${name.toLowerCase()} pour leurs supports${uni ? ` ${uni}` : ""}.`,
    `${name} complète vos supports${uni ? ` ${uni}` : ""} existants.`,
  ];
  const fmt = attrs?.formats.length
    ? ` Choisissez le format (${attrs.formats.slice(0, 4).join(", ")}) adapté à votre usage.`
    : attrs?.dimensions?.length
    ? ` Choisissez la dimension (${attrs.dimensions.slice(0, 3).join(", ")}) adaptée à votre usage.`
    : "";
  const mat = attrs?.matieres.length ? ` Support au choix : ${attrs.matieres.slice(0, 3).map((m) => m.toLowerCase()).join(", ")}.` : "";
  return `${heads[s % heads.length]}${fmt}${mat} Sélectionnez vos options ci-dessus pour l'adapter à votre projet ou demandez un devis personnalisé.`;
}

/* --------------------------------------------------------------------------
 * Produit : paragraphe « Qualité d'impression et finitions » construit à
 * partir des caractéristiques RÉELLES du SKU (Print.com). Aucun délai, prix
 * ou caractéristique inventé : chaque bribe provient de `attrs`.
 * ------------------------------------------------------------------------ */

function realQualityParagraph(
  name: string,
  attrs: ProductAttributes | undefined,
  seed: number,
  fallback: string,
  universe: string,
): string {
  if (isAccessoryProduct(name)) {
    const facts: string[] = [];
    if (attrs?.formats.length) facts.push(`formats ${attrs.formats.slice(0, 4).join(", ")}`);
    if (attrs?.dimensions?.length) facts.push(`dimensions ${attrs.dimensions.slice(0, 4).join(", ")}`);
    if (attrs?.matieres.length) facts.push(`matière ${attrs.matieres.slice(0, 3).join(", ")}`);
    const quantities = (attrs?.quantities || []).filter((q) => q > 0);
    if (quantities.length) facts.push(`quantités de ${quantities[0]} à ${quantities[quantities.length - 1]}`);
    return `${name} est un accessoire ou une structure associée au support indiqué par son nom. ${facts.length ? `Caractéristiques réellement proposées : ${frList(facts)}.` : "Les caractéristiques disponibles sont indiquées sur sa fiche."} Sélectionnez la référence adaptée à votre support avant de demander votre devis.`;
  }
  const varied = () => {
    // Pas d'attributs API : on varie sur le nom réel + l'univers réel.
    const openers = [
      `${name} est imprimé et façonné dans nos ateliers partenaires`,
      `Chaque ${name.toLowerCase()} est produit par un imprimeur partenaire sélectionné`,
      `La production de ${name.toLowerCase()} est confiée à un atelier spécialisé`,
      `${name} est fabriqué sur commande`,
    ];
    const tails = [
      "avec un contrôle de votre fichier PDF avant lancement.",
      "après vérification de votre fichier PDF et de vos options.",
      "avec relecture technique du fichier fourni avant impression.",
      "et un contrôle visuel de la commande avant expédition.",
    ];
    const uni = universe ? ` Ce produit relève de notre univers ${universe.replace(/-/g, " ")}.` : "";
    return `${openers[Math.abs(seed) % openers.length]} ${tails[Math.abs(seed >> 2) % tails.length]}${uni} Le délai exact est affiché lors de la configuration.`;
  };
  if (!attrs) return varied();

  const bits: string[] = [];
  if (attrs.matieres.length) {
    bits.push(`sur ${attrs.matieres.slice(0, 3).map((m) => m.toLowerCase()).join(", ")}`);
  }
  if (attrs.grammageMin && attrs.grammageMax) {
    bits.push(
      attrs.grammageMin === attrs.grammageMax
        ? `en ${attrs.grammageMin} g/m²`
        : `en grammages de ${attrs.grammageMin} à ${attrs.grammageMax} g/m²`,
    );
  }
  if (attrs.faces.length) bits.push(`en ${attrs.faces.join(" ou ")}`);

  const fin: string[] = [];
  for (const p of attrs.pelliculage) fin.push(`pelliculage ${p}`);
  if (attrs.vernis.length) fin.push("vernis sélectif");
  if (attrs.dorure) fin.push("dorure");
  if (attrs.coinsArrondis) fin.push("coins arrondis");
  if (attrs.decoupe) fin.push("découpe à la forme");
  if (attrs.oeillets) fin.push("œillets");

  const sentences: string[] = [];
  if (bits.length) {
    const heads = [
      `${name} est imprimé`,
      `Nous produisons ${name.toLowerCase()}`,
      `La fabrication de ${name.toLowerCase()} se fait`,
    ];
    sentences.push(`${heads[Math.abs(seed) % heads.length]} ${frList(bits)}.`);
  }
  if (fin.length) {
    sentences.push(
      fin.length === 1
        ? `Finition disponible sur ce produit : ${fin[0]}.`
        : `Finitions réellement disponibles : ${frList(fin)}.`,
    );
  }
  if (attrs.formats.length > 1) {
    sentences.push(`${attrs.formats.length} formats sont proposés, dont ${attrs.formats.slice(0, 3).join(", ")}.`);
  }
  const qs = attrs.quantities || [];
  if (qs.length > 1) {
    sentences.push(`Les quantités vont de ${qs[0]} à ${qs[qs.length - 1]} exemplaires, avec un tarif dégressif.`);
  }
  if (attrs.exterieur) sentences.push("Les matières retenues sont adaptées à un usage extérieur.");
  if (!sentences.length) return varied();
  if (!sentences[0].toLowerCase().includes(name.toLowerCase().slice(0, 12))) {
    const heads2 = [
      `${name} est produit sur commande par notre imprimeur partenaire.`,
      `Chaque ${name.toLowerCase()} est fabriqué à la commande.`,
      `${name} est réalisé d'après le fichier que vous fournissez.`,
    ];
    sentences.unshift(heads2[Math.abs(seed) % heads2.length]);
  }
  sentences.push("Votre fichier PDF est vérifié avant impression et le délai est affiché lors de la configuration.");
  return sentences.join(" ");
}

/* --------------------------------------------------------------------------
 * Produit : FAQ enrichie avec les caractéristiques RÉELLES du SKU.
 * ------------------------------------------------------------------------ */
function realProductFaq(
  name: string,
  lower: string,
  attrs: ProductAttributes | undefined,
  famFaq: { q: string; a: string }[],
  sectors: string[],
  events: string[],
): { q: string; a: string }[] {
  const out: { q: string; a: string }[] = [];
  if (attrs) {
    if (attrs.formats.length) {
      out.push({
        q: `Quels formats sont disponibles pour ${lower} ?`,
        a: `Les formats proposés sont : ${attrs.formats.slice(0, 8).join(", ")}. Sélectionnez le vôtre en ligne, avec un tarif sur devis.`,
      });
    }
    if ((attrs.dimensions || []).length) {
      out.push({
        q: `Quelles dimensions exactes pour ${lower} ?`,
        a: `Les dimensions réellement proposées sont : ${(attrs.dimensions || []).slice(0, 6).join(", ")}. Elles s'affichent au moment de la configuration.`,
      });
    }
    if ((attrs.grammages || []).length > 1) {
      out.push({
        q: `Quels grammages sont proposés pour ${lower} ?`,
        a: `Les grammages disponibles sont : ${(attrs.grammages || []).join(", ")} g/m². Un grammage plus élevé donne un support plus rigide.`,
      });
    } else if (attrs.grammageMin && attrs.grammageMax && attrs.grammageMin !== attrs.grammageMax) {
      out.push({
        q: `Quel grammage choisir pour ${lower} ?`,
        a: `Ce produit est proposé de ${attrs.grammageMin} à ${attrs.grammageMax} g/m². Le choix se fait directement dans le configurateur.`,
      });
    }
    if (attrs.matieres.length) {
      out.push({
        q: `Sur quelles matières ${lower} est-il imprimé ?`,
        a: `Les supports disponibles sont : ${attrs.matieres.join(", ")}.${attrs.exterieur ? " Certaines matières conviennent à un usage extérieur." : ""}`,
      });
    }
    const fin: string[] = [];
    for (const p of attrs.pelliculage) fin.push(`pelliculage ${p}`);
    if (attrs.vernis.length) fin.push("vernis sélectif");
    if (attrs.dorure) fin.push("dorure");
    if (attrs.coinsArrondis) fin.push("coins arrondis");
    if (attrs.decoupe) fin.push("découpe à la forme");
    if (attrs.oeillets) fin.push("œillets");
    if (fin.length) {
      out.push({
        q: `Quelles finitions sont possibles sur ${lower} ?`,
        a: `Finitions réellement disponibles : ${fin.join(", ")}. Sélectionnez vos finitions dans le configurateur et demandez votre devis personnalisé.`,
      });
    }
    const qs = attrs.quantities || [];
    if (qs.length > 1) {
      out.push({
        q: `Quelle quantité minimum pour ${lower} ?`,
        a: `Les quantités proposées vont de ${qs[0]} à ${qs[qs.length - 1]} exemplaires (dont ${qs.slice(0, 5).join(", ")}), avec un tarif dégressif sur les volumes.`,
      });
    }
    if (attrs.faces.includes("recto verso")) {
      out.push({
        q: `${name} peut-il être imprimé recto verso ?`,
        a: `Oui : ce produit est proposé en ${attrs.faces.join(" ou ")}. L'option se choisit en ligne avant l'ajout au panier.`,
      });
    }
  }
  if (sectors.length) {
    out.push({
      q: `Qui commande ${lower} ?`,
      a: `Principalement : ${sectors.slice(0, 3).map((s) => s.split(" :")[0].toLowerCase()).join(", ")}.`,
    });
  }
  if (events.length) {
    out.push({
      q: `Pour quelles occasions utiliser ${lower} ?`,
      a: `Notamment : ${events.slice(0, 3).map((e) => e.split(" :")[0].toLowerCase()).join(", ")}.`,
    });
  }
  const seen = new Set<string>();
  const merged: { q: string; a: string }[] = [];
  for (const f of [...out, ...famFaq]) {
    const k = f.q.trim().toLowerCase();
    if (!seen.has(k)) { seen.add(k); merged.push(f); }
  }
  return merged.slice(0, 6);
}

/**
 * Univers pour lesquels l'intention « publicitaire » est réellement
 * pertinente (PLV, signalétique, textile, goodies, adhésifs de communication).
 * Volontairement EXCLUS : impression-papier administrative et emballages-sacs.
 */
const AD_UNIVERSES = new Set([
  "objets-publicitaires-cadeaux",
  "textiles-accessoires",
  "publicite-exterieure",
  "publicite-interieure",
  "panneaux-baches-vinyles-toiles",
  "etiquettes-stickers",
]);
/** Familles papier où « publicitaire » reste exact (support de communication). */
const AD_PRINT_FAMILIES = new Set([
  "flyer", "affiche", "brochure", "roll-up", "banner", "panneau", "adhesif",
]);

/** Meta produit factuelle : nom API + options réelles + promesse vérifiée. */
function productMetaDescription(name: string, attrs: ProductAttributes | undefined, intent: string): string {
  if (!attrs) return "";
  const bits: string[] = [];
  const pref = ["A5", "A4", "A6", "DL", "A3"];
  const fmts = [...attrs.formats].sort((a, b) => (pref.indexOf(a) + 1 || 99) - (pref.indexOf(b) + 1 || 99));
  if (fmts.length) bits.push(`format${fmts.length > 1 ? "s" : ""} ${fmts.slice(0, 3).join(", ")}`);
  if (attrs.faces.includes("recto verso")) bits.push("recto ou recto verso");
  if (attrs.pelliculage.length) bits.push(`pelliculage ${attrs.pelliculage.slice(0, 2).join(", ")}`);
  if (attrs.dorure) bits.push("dorure");
  if (attrs.exterieur) bits.push("usage extérieur");
  if (!bits.length) return "";
  bits.splice(3);
  const verb = intent === "accessory" ? "à sélectionner selon votre support" : intent === "print" ? "à imprimer" : "à personnaliser avec votre logo";
  return `${name} ${verb} : ${bits.join(", ")}. Tarif sur devis, configuration en ligne et livraison en France.`;
}

/** Meta sous-catégorie : produits API réels rattachés (nombre + exemples). */
function subMetaDescription(subName: string, catName: string, skus: string[]): string {
  const names = skus.filter(Boolean).slice(0, 3);
  const n = skus.length;
  const base = n
    ? `${subName} : ${n} produit${n > 1 ? "s" : ""} à configurer en ligne${names.length ? ` (${names.join(", ")})` : ""}.`
    : `${subName} : impression professionnelle en ligne (${catName.toLowerCase()}).`;
  const full = `${base} Tarif sur devis, livraison en France.`;
  return full.length <= 158 ? full : truncate(`${subName} : ${n} produit${n > 1 ? "s" : ""} à configurer en ligne. Tarif sur devis, livraison en France.`, 158);
}

/** Meta catégorie : description éditoriale + sous-rubriques réelles si place. */
function catMetaDescription(catName: string, desc: string, subs: string[]): string {
  const withSubs = `${catName} : ${subs.slice(0, 3).join(", ").toLowerCase()} et plus. Tarif sur devis, configuration en ligne, livraison en France.`;
  if (subs.length && withSubs.length <= 158) return withSubs;
  return truncate(desc, 158);
}

function truncate(s: string, max = 158): string {

  const clean = s.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  // Prefer keeping whole sentences (no mid-word cut, no ellipsis in SERP).
  const sentences = clean.split(/(?<=[.!?])\s+/);
  let out = "";
  for (const sentence of sentences) {
    const next = out ? `${out} ${sentence}` : sentence;
    if (next.length > max) break;
    out = next;
  }
  if (out.length >= Math.min(80, max * 0.5)) return out;
  // Fallback: cut on a word boundary and close the sentence cleanly.
  const cut = clean.slice(0, max).replace(/[\s,;:–-]+\S*$/, "").replace(/[.,;:–-]+$/, "");
  return `${cut}.`;
}

/** Builds a SERP-safe title (<= max chars) without ever cutting mid-word. */
function fitTitle(name: string, variants: string[], max = 60): string {
  const clean = (s: string) => s.replace(/\s+/g, " ").trim();
  // Le rendu ajoute " | J2L Print" quand la marque est absente : on mesure la
  // longueur réellement affichée dans les SERP.
  const rendered = (s: string) => (s.includes("J2L Print") ? s : `${s} | J2L Print`);
  for (const variant of variants) {
    const v = clean(variant);
    if (rendered(v).length <= max) return v;
  }

  const short = clean(`${name} | J2L Print`);
  if (short.length <= max) return short;
  const suffix = " | J2L Print";
  const room = max - suffix.length;
  const full = clean(name);
  // Le qualificatif final (après " - " ou " – ") distingue souvent deux produits
  // jumeaux (offset/digital vs jet d'encre). On le conserve en priorité.
  const parts = full.split(/\s[–-]\s/);
  if (parts.length > 1) {
    const qualifier = parts[parts.length - 1].trim();
    const head = parts.slice(0, -1).join(" - ").trim();
    const sep = " – ";
    const headRoom = room - qualifier.length - sep.length;
    if (headRoom >= 12) {
      const cutHead = head.slice(0, headRoom).replace(/[\s,;:–-]+\S*$/, "");
      return `${cutHead}${sep}${qualifier}${suffix}`;
    }
  }
  const trimmedName = full.slice(0, room).replace(/[\s,;:–-]+\S*$/, "");
  return `${trimmedName}${suffix}`;
}



export async function buildProductPages(): Promise<SeoPage[]> {
  const home: BreadcrumbItemLite = { name: "Accueil", path: "/" };

  // 1. Public catalog = every SKU mapped to at least one category.
  const mappings = await rest<{ sku: string; category_id: string }>(
    "product_category_mappings?select=sku,category_id",
  );
  if (!mappings.length) return [];
  const skuCategories = new Map<string, string[]>();
  for (const m of mappings) {
    if (!m?.sku || !m?.category_id) continue;
    if (!skuCategories.has(m.sku)) skuCategories.set(m.sku, []);
    skuCategories.get(m.sku)!.push(m.category_id);
  }

  // 2. Category tree (for breadcrumbs).
  const cats = await rest<{ id: string; slug: string; name: string; parent_id: string | null }>(
    "product_categories?select=id,slug,name,parent_id",
  );
  const catById = new Map(cats.map((c) => [c.id, c]));

  // 3. Merged catalog (names + thumbnails) from Print.com via the proxy.
  const catalog = await fetchCatalogProducts();
  if (!catalog.size) return [];

  const productCrumb = (sku: string, name: string): BreadcrumbItemLite[] => {
    const ids = skuCategories.get(sku) || [];
    const resolved = ids.map((id) => catById.get(id)).filter(Boolean) as typeof cats;
    const sub = resolved.find((c) => c.parent_id);
    const top = sub ? catById.get(sub.parent_id!) : resolved.find((c) => !c.parent_id);
    const crumb: BreadcrumbItemLite[] = [home, { name: "Catalogue", path: "/catalogue" }];
    if (top) crumb.push({ name: top.name, path: `/categorie/${top.slug}` });
    if (top && sub) crumb.push({ name: sub.name, path: `/categorie/${top.slug}/${sub.slug}` });
    crumb.push({ name, path: `/products/${sku}` });
    return crumb;
  };

  const pages: SeoPage[] = [];
  // Only PUBLIC products (mapped to a category), sorted for deterministic output.
  const publicSkus = [...skuCategories.keys()]
    .filter((sku) => catalog.has(sku) && !isExcludedSku(sku))
    .sort();

  // Resolve the TOP category id of a SKU (for sibling/complementary products).
  const topIdOf = (sku: string): string | undefined => {
    const ids = skuCategories.get(sku) || [];
    const resolved = ids.map((id) => catById.get(id)).filter(Boolean) as typeof cats;
    const sub = resolved.find((c) => c.parent_id);
    const top = sub ? catById.get(sub.parent_id!) : resolved.find((c) => !c.parent_id);
    return top?.id;
  };
  const relatedCatalog: RelatedProductCandidate[] = publicSkus.map((sku) => {
    const name = twinDisplayName(sku, catalog.get(sku)?.name || sku);
    return {
      sku,
      name,
      topId: topIdOf(sku),
      subcategoryIds: (skuCategories.get(sku) || []).filter((id) => catById.get(id)?.parent_id),
      family: detectFamily(name, sku),
    };
  });

  // Real Print.com attributes (formats, faces, matières, finitions…) for every
  // public SKU. Cached + refreshed defensively; drives factual, non-invented
  // long-tail SEO expressions and a visible "Formats et options" block.
  const attrMap = await loadProductAttributes(publicSkus, SB, ANON);

  // Real HT price for each product's DEFAULT configuration (identical to the
  // configurator). Cached + refreshed defensively; drives the Product JSON-LD
  // `offers` block. Never alters visible prices, the cart or the quote flow.
  const priceMap = await loadProductPrices(publicSkus, SB, ANON);

  for (const sku of publicSkus) {
    const prod = catalog.get(sku)!;
    // Unique, factual display name for twin SKUs that share an identical
    // catalog name (prevents duplicate title/description/H1/intro).
    const name = twinDisplayName(sku, prod.name || sku);
    const seo = getProductSEOData(name, sku);
    const crumb = productCrumb(sku, name);
    const path = `/products/${sku}`;
    const lower = name.toLowerCase();
    const seed = seedFrom(sku);

    // Real, factual attributes from the Print.com API (never invented).
    const attrs: ProductAttributes | undefined = attrMap.get(sku);
    const attrBullets = attrs ? productAttributeBullets(attrs) : [];
    const attrPhrases = attrs ? productAttributePhrases(attrs, seed) : [];

    // Univers réel du produit (catégorie racine) → métiers & occasions.
    const topSlugEarly = crumb.find((c) => c.path.startsWith("/categorie/"))?.path.split("/")[2] || "";
    const secBullets = sectorBullets(topSlugEarly, seed, 5);
    const evtBullets = eventBullets(topSlugEarly, seed, 3);

    // Règle centrale : si aucune famille sémantique n'est détectée pour ce SKU,
    // la description est reconstruite à partir des données RÉELLES (univers +
    // attributs Print.com) au lieu du bloc générique.
    const famEarly = detectFamily(name, sku);
    const introText = famEarly ? seo.intro : realIntro(name, attrs, topSlugEarly, seed);
    const usageText = famEarly ? seo.useCases : realUseCases(name, attrs, topSlugEarly, seed);

    const markingFileTips = [
      "Fournissez un logo vectoriel (PDF/AI/EPS) pour un marquage net.",
      "Préparez votre visuel aux dimensions de la zone de personnalisation indiquée sur la fiche.",
      "Vectorisez vos textes ou intégrez les polices utilisées.",
      "Utilisez un visuel suffisamment détaillé pour la taille de marquage choisie.",
    ];
    const markingFamily = famEarly && ["pen", "notebook", "keyring", "mug", "bottle", "bag", "t-shirt"].includes(famEarly);
    const fileTips = markingFamily ? pickN(markingFileTips, seed, 3) : seo.fileTips;
    const sections = [
      { heading: `À quoi sert votre ${lower} ?`, paragraphs: [usageText] },

      // Real formats / faces / matières / finitions available for THIS product.
      ...(attrBullets.length >= 2
        ? [{ heading: "Formats et options disponibles", bullets: attrBullets }]
        : []),
      { heading: "Qualité d'impression et finitions", paragraphs: [realQualityParagraph(name, attrs, seed, seo.quality, topSlugEarly)] },
      // Visible file-preparation advice — masked when data is insufficient.
      ...(!isAccessoryProduct(name, sku) && fileTips && fileTips.length >= 3
        ? [{ heading: "Conseils pour préparer votre fichier", bullets: fileTips }]
        : []),
      ...(secBullets.length
        ? [{ heading: `Professionnels qui commandent ${lower}`, bullets: secBullets }]
        : []),
      ...(evtBullets.length
        ? [{ heading: "Occasions et événements concernés", bullets: evtBullets }]
        : []),
    ];

    const related = crumb
      .filter((c) => c.path.startsWith("/categorie/"))
      .map((c) => ({ label: c.name, path: c.path }));

    // Related products: same family and/or same real subcategory. Never fill
    // this block with an unrelated SKU merely because it shares a top universe.
    const currentRelated = relatedCatalog.find((item) => item.sku === sku)!;
    const complementaryProducts = selectRelatedProducts(currentRelated, relatedCatalog, 6)
      .map((item) => ({ label: item.name, path: `/products/${item.sku}` }));

    // Commercial & seeded title/meta so snippets stay unique, vendeurs and
    // never reduced to a raw SKU.
    // Commercial intent depends on the REAL product family: a printed support
    // ("imprimer / impression") vs. a goodie or a textile ("personnalisé /
    // marquage / avec logo"). Prevents "Imprimer un stylo en ligne".
    const topSlug = crumb.find((c) => c.path.startsWith("/categorie/"))?.path.split("/")[2] || "";
    // Intention « publicitaire » : appliquée UNIQUEMENT aux univers et
    // familles où elle est factuellement exacte (PLV, signalétique, adhésifs
    // de communication, textile, goodies) — jamais aux emballages ni aux
    // imprimés administratifs.
    const famKey = famEarly;
    const adRelevant =
      AD_UNIVERSES.has(topSlug) || (famKey ? AD_PRINT_FAMILIES.has(famKey) : false);
    const accessory = isAccessoryProduct(name, sku);
    const intent: "print" | "goodie" | "textile" | "accessory" =
      accessory ? "accessory"
        : topSlug === "objets-publicitaires-cadeaux" ? "goodie"
        : topSlug === "textiles-accessoires" ? "textile"
        : "print";

    const titleVariants =
      intent === "goodie"
        ? [
            `${name} personnalisé | tarif sur devis – J2L Print`,
            `${name} publicitaire à personnaliser | J2L Print`,
            `${name} avec logo – Objet publicitaire | J2L Print`,
            `${name} personnalisable en ligne | J2L Print`,
          ]
        : intent === "textile"
        ? [
            `${name} personnalisé | tarif sur devis – J2L Print`,
            `${name} avec logo – Textile personnalisé | J2L Print`,
            `${name} personnalisable en ligne | J2L Print`,
            `${name} floqué ou brodé sur mesure | J2L Print`,
          ]
        : adRelevant
        ? [
            `${name} publicitaire personnalisé | J2L Print`,
            `${name} publicitaire sur mesure – Impression | J2L Print`,
            `${name} pas cher à personnaliser | J2L Print`,
            `Imprimer ${lower} publicitaire en ligne – J2L Print`,
          ]
        : [
            `${name} personnalisé | tarif sur devis – J2L Print`,
            `${name} sur mesure – Impression en ligne | J2L Print`,
            `${name} pas cher à personnaliser | J2L Print`,
            `Imprimer ${lower} en ligne – J2L Print`,
          ];
    const descVariants =
      intent === "accessory"
        ? [
            `${name} : consultez les caractéristiques et les options réellement disponibles pour cette référence, puis demandez votre devis.`,
            `${name} pour compléter votre support : dimensions et options propres à cette référence, avec tarif sur devis et livraison en France.`,
          ]
        : intent === "goodie"
        ? [
            `Commandez ${lower} personnalisé avec votre logo : coloris et options de marquage au choix. Tarif sur devis et livraison en France.`,
            `${name} publicitaire à personnaliser selon vos besoins : configuration en ligne, tarif dégressif et livraison en France.`,
            `Besoin de ${lower} publicitaire ? Personnalisez-le en quelques clics : options sur mesure, prix transparent et tarif sur devis.`,
            `${name} personnalisable avec votre logo par J2L Print. Choisissez vos options, demandez votre devis et un accompagnement dédié.`,
          ]
        : intent === "textile"
        ? [
            `Commandez ${lower} personnalisé avec votre logo : tailles, coloris et marquage au choix. Tarif sur devis et livraison en France.`,
            `${name} à personnaliser pour vos équipes ou vos événements : configuration en ligne, tarif dégressif et livraison en France.`,
            `Besoin de ${lower} personnalisé ? Choisissez tailles, coloris et marquage en ligne, avec un prix transparent et un tarif sur devis.`,
            `${name} personnalisé avec votre logo par J2L Print. Sélectionnez vos options, demandez votre devis et profitez d'un suivi dédié.`,
          ]
        : adRelevant
        ? [
            `Configurez ${lower} publicitaire personnalisé et demandez un devis : formats, matières et finitions au choix. Tarif sur devis.`,
            `${name} publicitaire à personnaliser selon vos besoins : configuration en ligne, tarif dégressif et livraison en France.`,
            `Besoin de ${lower} publicitaire ? Choisissez vos options en ligne : prix transparent, tarif sur devis et expédition soignée.`,
            `${name} publicitaire imprimé sur mesure par J2L Print. Sélectionnez vos options et demandez votre devis.`,
          ]
        : [
            `Configurez ${lower} personnalisé et demandez un devis : formats, matières et finitions au choix. Tarif sur devis et livraison en France.`,
            `${name} de qualité professionnelle à personnaliser selon vos besoins. Configuration en ligne, tarif dégressif, fichiers vérifiés et livraison en France.`,
            `Besoin de ${lower} ? Créez le vôtre en quelques clics : options sur mesure, prix transparent, tarif sur devis et expédition soignée en France.`,
            `${name} imprimé sur mesure par J2L Print. Choisissez vos options, demandez votre devis et profitez d'un accompagnement et d'une livraison France entière.`,
          ];
    // Règle globale : nom API exact en tête + spécification réelle (1er format
    // API) + intention d'achat. Plus de « pas cher » ni d'accord de genre faux.
    const spec = attrs && attrs.formats.length
      ? (["A5", "A4", "A6", "DL", "A3"].map((f) => attrs.formats.find((x) => x === f)).find(Boolean) || attrs.formats[0])
      : "";
    const parentName = [...crumb].reverse().find((c) => c.path.startsWith("/categorie/"))?.name || "";
    const intentTitles =
      intent === "accessory"
        ? [`${name} – Accessoire et support`, name]
        : intent === "goodie"
        ? [`${name} avec logo – Objet publicitaire`, `${name} avec logo`]
        : intent === "textile"
        ? [`${name} avec logo – Marquage textile`, `${name} avec logo`]
        : [
            ...(spec ? [`${name} ${spec} – Impression en ligne`] : []),
            ...(parentName ? [`${name} – Impression en ligne, ${parentName}`] : []),
            `${name} – Impression en ligne`,
            `Impression ${name} en ligne`,
          ];
    const seededTitles = [...intentTitles, name];
    const dedupe = (x: string) => x
      .replace(/\b(personnalisée?s?)\s+personnalisée?s?\b/gi, "$1")
      .replace(/\b(publicitaires?)\s+publicitaires?\b/gi, "$1")
      .replace(/\b(\p{L}+)\s+\1\b/giu, "$1");
    const title = dedupe(fitTitle(name, seededTitles, 60));
    // Meta description : on choisit la 1re variante dont la version tronquée
    // reste dans la fenêtre SERP utile (90–158 car.) — évite les snippets
    // trop courts qui plombent le CTR.
    const factualDesc = productMetaDescription(name, attrs, intent);
    const descCandidates0 = [
      ...(factualDesc ? [factualDesc] : []),
      descVariants[seed % descVariants.length],
      ...descVariants,
    ];
    const descCandidates = descCandidates0.map(dedupe);
    const description =
      descCandidates
        .map((d) => truncate(d, 158))
        .find((d) => d.length >= 90 && d.length <= 158) ||
      truncate(descVariants[seed % descVariants.length], 158);



    // Extra intro paragraph built ONLY from real available attributes.
    const specSentence = attrs ? (() => {
      const bits: string[] = [];
      if (attrs.formats.length) bits.push(`formats ${attrs.formats.slice(0, 4).join(", ")}`);
      if (attrs.faces.includes("recto verso")) bits.push("impression recto ou recto verso");
      if (attrs.pelliculage.length) bits.push(`pelliculage ${attrs.pelliculage.join(", ")}`);
      if (attrs.dorure) bits.push("dorure");
      if (attrs.exterieur) bits.push("usage extérieur résistant");
      return bits.length ? `Options réellement disponibles : ${frList(bits)}. Configurez le tout en ligne pour préparer votre demande de devis.` : "";
    })() : "";
    const productIntro = specSentence ? [introText, specSentence] : [introText];

    // FAQ enriched with a real-formats question when we have the data.
    const productFaq = realProductFaq(name, lower, attrs, seo.faq, secBullets, evtBullets);

    // Merge name-based + attribute-derived keywords (deduped, order-stable).
    const productKw = (() => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const v of [...productKeywords(name), ...attrPhrases, ...sectorEventKeywords(topSlugEarly, lower, seed)]) {
        const k = v.trim().toLowerCase();
        if (v && !seen.has(k)) { seen.add(k); out.push(v.trim()); }
      }
      return out;
    })();

    pages.push({
      path,
      title,
      description,
      h1: name,
      intro: productIntro,
      breadcrumb: crumb,
      sections,
      cta: { label: "Demander un devis", path: "/#devis" },
      faq: productFaq,
      internalLinks: [
        ...(related.length ? [{ heading: "Catégorie", links: related }] : []),
        ...(complementaryProducts.length ? [{ heading: "Produits complémentaires", links: complementaryProducts }] : []),
        {
          heading: "Nos services",
          links: [
            { label: "Impression numérique", path: "/impression-numerique" },
            { label: "Grand format", path: "/grand-format" },
            { label: "Supports publicitaires", path: "/supports-publicitaires" },
            { label: "Personnalisation", path: "/personnalisation" },
          ],
        },
        { heading: "Catalogue", links: [{ label: "Voir tout le catalogue", path: "/catalogue" }] },
      ],
      jsonLd: [
        breadcrumbLd(crumb),
        productLd({
          name,
          description: truncate(introText, 300),
          sku,
          path,
          image: prod.thumbnailUrl || null,
          // Real HT price of the DEFAULT configuration (from the configurator).
          // Undefined when the API can't resolve one → `offers` is simply omitted.
          fromPrice: priceMap.get(sku)?.price ?? null,
          color: priceMap.get(sku)?.color ?? null,
        }),
        ...(productFaq && productFaq.length ? [faqLd(productFaq)] : []),
      ],
      ogType: "product",
      // Real product photo as social preview when the catalog provides one.
      ...(prod.thumbnailUrl ? { ogImage: prod.thumbnailUrl } : {}),
      // Real supplier modification date → sitemap <lastmod>.
      ...(prod.updatedAt ? { lastmod: String(prod.updatedAt).slice(0, 10) } : {}),
      keywords: productKw,
    });
  }

  pages.push(...unmappedSamplePages(catalog, pages));
  return pages;
}


/* ----------------------------------------------------------------------------
 * Theme pages (/themes and /themes/:slug)
 * ----------------------------------------------------------------------------
 * Prerenders the themes index and one page per theme so the Cloudflare worker
 * serves real crawler-readable HTML (own title/canonical/H1/content) instead of
 * the SPA homepage fallback. Never touches prices, the Print.com API, the
 * configurator or the product/theme mappings — it only emits editorial SEO
 * content and links toward the existing /themes/:slug runtime routes.
 */
interface ThemeLite {
  slug: string;
  name: string;
  description: string | null;
  sort_order: number;
}

export async function buildThemePages(productLabels: Record<string, string> = {}): Promise<SeoPage[]> {
  const home: BreadcrumbItemLite = { name: "Accueil", path: "/" };

  const themes = (await rest<ThemeLite & { id: string }>(
    "product_themes?select=id,slug,name,description,sort_order&order=sort_order",
  )).filter((t) => t?.slug && t?.name && !isRemovedTheme(t.slug));
  if (!themes.length) return [];

  // Real theme ↔ product mappings so each theme page links to existing,
  // sellable product pages (no orphan theme page).
  const themeMappings = await rest<{ sku: string; theme_id: string }>(
    "product_theme_mappings?select=sku,theme_id",
  );
  const skusByTheme = new Map<string, string[]>();
  for (const m of themeMappings) {
    if (!m?.sku || !m?.theme_id) continue;
    if (!productLabels[m.sku]) continue; // only sellable, prerendered products
    const list = skusByTheme.get(m.theme_id) || [];
    list.push(m.sku);
    skusByTheme.set(m.theme_id, list);
  }

  const themesCrumb = [home, { name: "Catalogue", path: "/catalogue" }, { name: "Thèmes", path: "/themes" }];
  const themeLinks: LinkItem[] = themes.map((t) => ({ label: t.name, path: `/themes/${t.slug}` }));


  const pages: SeoPage[] = [];

  // ── Themes index ──
  pages.push({
    path: "/themes",
    title: THEMES_TITLE,
    description: THEMES_DESCRIPTION,
    h1: THEMES_H1,
    intro: THEMES_INTRO,
    sections: [
      ...THEMES_SECTIONS,
      {
        heading: "Nos thèmes et leurs produits",
        bullets: themes.map((t) => {
          const n = new Set(skusByTheme.get(t.id) || []).size;
          return n ? `${t.name} : ${n} produit${n > 1 ? "s" : ""} à configurer en ligne` : t.name;
        }),
      },
    ],
    faq: THEMES_FAQ,
    breadcrumb: themesCrumb,
    internalLinks: [
      { heading: "Tous les thèmes", links: themeLinks },
      { heading: "Nos services", links: SERVICE_LINKS },
    ],
    jsonLd: [
      breadcrumbLd(themesCrumb),
      collectionPageLd({
        name: "Thèmes J2L Print",
        description: "Toutes nos collections thématiques d'impression et supports de communication.",
        path: "/themes",
        items: themes.map((t) => ({ name: t.name, path: `/themes/${t.slug}` })),
      }),
    ],
    ogType: "website",
  });

  // ── One page per theme ──
  for (const t of themes) {
    const path = `/themes/${t.slug}`;
    const crumb = [...themesCrumb, { name: t.name, path }];
    const desc = t.description?.trim()
      ? truncate(t.description)
      : truncate(
          `Thème « ${t.name} » : découvrez une sélection de produits d'impression personnalisée adaptés à ${t.name.toLowerCase()}. Configuration en ligne, tarif sur devis et livraison en France.`,
        );
    const others = themeLinks.filter((l) => l.path !== path).slice(0, 8);
    const themeSkus = (skusByTheme.get(t.id) || []).slice().sort();
    const themeProducts: LinkItem[] = themeSkus
      .slice(0, 24)
      .map((sku) => ({ label: productLabels[sku], path: `/products/${sku}` }));
    const faq = [
      {
        q: `Que contient le thème « ${t.name} » ?`,
        a: `Le thème « ${t.name} » rassemble une sélection de produits d'impression à configurer en ligne — format, matière, finitions et quantité — livrés en France.`,
      },
      {
        q: "Comment commander un produit du thème ?",
        a: "Choisissez un produit du thème, configurez-le en ligne dans le catalogue, puis demandez votre devis.",
      },
    ];
    pages.push({
      path,
      title: fitTitle(t.name, [
        `${t.name} – Thème impression personnalisée | J2L Print`,
        `Thème ${t.name} – Impression | J2L Print`,
        `${t.name} | J2L Print`,
      ], 60),

      description: desc,
      h1: t.name,
      intro: [
        `Découvrez la collection « ${t.name} » de J2L Print : une sélection de supports d'impression personnalisée à configurer en ligne et à recevoir en France.`,
      ],
      breadcrumb: crumb,
      cta: themeProducts.length
        ? { label: `Configurer ${themeProducts[0].label}`, path: themeProducts[0].path }
        : { label: "Voir tout le catalogue", path: "/catalogue" },
      faq,
      ...(themeProducts.length
        ? {
            productGrid: {
              heading: `Produits du thème « ${t.name} »`,
              intro: "Configurez votre produit en ligne : format, matière, finitions et quantité.",
              cards: themeProducts.map((l) => ({
                label: l.label,
                path: l.path,
                icon: "Package",
                description: `${l.label} personnalisable en ligne, livré en France.`,
              })),
            },
          }
        : {}),
      internalLinks: [
        ...(themeProducts.length ? [{ heading: "Produits associés", links: themeProducts }] : []),
        { heading: "Autres thèmes", links: others },
        { heading: "Catalogue", links: [{ label: "Voir tout le catalogue", path: "/catalogue" }] },
        { heading: "Nos services", links: SERVICE_LINKS },
      ],

      jsonLd: [
        breadcrumbLd(crumb),
        webPageLd({ name: t.name, description: desc, path }),
        faqLd(faq),
      ],
      ogType: "website",
    });
  }

  return pages;
}


type BreadcrumbItemLite = { name: string; path: string };

export function slugify(s: string): string {
  return s
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** Pure geographic projection, also used for scoped restoration without
 * catalogue requests, product repricing or regeneration of other pages. */
export function buildGeographicPages(): SeoPage[] {
  const geo = loadGeo();
  const pages: SeoPage[] = [];
  const home = { name: "Accueil", path: "/" };
  // Remove consecutive identical labels (e.g. city == department: Paris > Paris).
  const dedupeCrumb = <T extends { name: string }>(items: T[]): T[] =>
    items.filter((it, i) => i === 0 || it.name.trim().toLowerCase() !== items[i - 1].name.trim().toLowerCase());
  // ── Geographic pages (599 cities / 101 departments / 18 regions) ──
  const cityBySlug = new Map(geo.cities.map((c) => [c.slug, c]));
  const deptBySlug = new Map(geo.departments.map((d) => [d.slug, d]));
  const deptNameByCode = new Map(geo.departments.map((d) => [d.code, d.name]));
  /** Faits officiels d'un département (préfecture, population, communes, limitrophes). */
  const deptFacts = (code: string) => {
    const f = (localFacts.departments as Record<string, { prefecture: string; population: number; communes: number; borders: string[] }>)[code];
    return f && { prefecture: f.prefecture, population: f.population, communes: f.communes,
      borderNames: f.borders.map((c) => deptNameByCode.get(c) || "").filter(Boolean) };
  };
  const variedCats = () => CATEGORY_LINKS_VARIED.map((l) => ({ label: l.anchor, path: l.path }));
  const variedServices = () => SERVICE_LINKS_VARIED.map((l) => ({ label: l.anchor, path: l.path }));
  const actionLinks = [
    { label: "demander un devis personnalisé", path: "/#devis" },
    { label: "voir tout le catalogue", path: "/catalogue" },
  ];

  // ── J2L ecosystem links (deterministic subset per page) ──
  // villes : 1 à 2 liens · départements : 2 à 3 · régions : les 4.
  const ecoLinks = (seed: number, n: number): LinkItem[] => {
    const out: LinkItem[] = [];
    const start = seed % J2L_ECOSYSTEM.length;
    for (let i = 0; i < Math.min(n, J2L_ECOSYSTEM.length); i++) {
      out.push(J2L_ECOSYSTEM[(start + i) % J2L_ECOSYSTEM.length]);
    }
    return out;
  };
  const ecoGroup = (seed: number, n: number) => ({
    heading: "L'écosystème J2L",
    links: ecoLinks(seed, n),
  });

  // ── Hero assignment with neighbour avoidance ──
  // Deterministic base index (archetype + seed) then, if a neighbouring city
  // already uses the same hero, shift to the next free one so two adjacent
  // cities rarely share the exact same visual.
  const cityHero = new Map<string, number>();
  for (const gc of geo.cities) {
    const arch = cityArchetype({
      name: gc.name, slug: gc.slug, cp: gc.postalCodes[0] || "",
      department: gc.departmentName, departmentSlug: gc.departmentSlug,
      region: gc.regionName, regionSlug: gc.regionSlug, neighbors: [],
      economy: CITY_PROFILES[gc.slug]?.economy, audiences: CITY_PROFILES[gc.slug]?.audiences,
    });
    let idx = cityHeroIndex(arch, seedOf(gc.slug));
    const usedByNeighbors = new Set<number>();
    for (const ns of gc.nearbyCitySlugs || []) {
      if (cityHero.has(ns)) usedByNeighbors.add(cityHero.get(ns)!);
    }
    for (let step = 0; step < HERO_BANK.length && usedByNeighbors.has(idx); step++) {
      idx = (idx + 1) % HERO_BANK.length;
    }
    cityHero.set(gc.slug, idx);
  }

  // ── Zones desservies (/imprimerie) ──
  // Véritable annuaire des zones couvertes : il sert de parent de fil d'Ariane
  // aux 488 pages ville/département/région, qui pointaient jusqu'ici vers une
  // URL inexistante (404). Contenu factuel, uniquement des liens réels.
  {
    const zoneCrumb = [home, { name: "Zones desservies", path: "/imprimerie" }];
    const regionGroups = geo.regions
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, "fr"))
      .map((r) => {
        const deps = geo.departments
          .filter((d) => d.regionSlug === r.slug)
          .sort((a, b) => a.code.localeCompare(b.code, "fr"));
        const cities = geo.cities
          .filter((c) => c.regionSlug === r.slug)
          .sort((a, b) => a.name.localeCompare(b.name, "fr"));
        return {
          heading: r.name,
          links: [
            { label: `Imprimerie en ${r.name}`, path: `/region/${r.slug}` },
            ...deps.map((d) => ({ label: `${d.name} (${d.code})`, path: `/departement/${d.slug}` })),
            ...cities.map((c) => ({ label: `Imprimerie ${c.name}`, path: `/ville/${c.slug}` })),
          ],
        };
      });
    pages.push({
      path: "/imprimerie",
      title: "Zones desservies – Imprimerie en ligne en France",
      description:
        `J2L Print imprime et livre en France : ${geo.regions.length} régions, ${geo.departments.length} départements et ${geo.cities.length} villes avec une page dédiée.`,
      h1: "Zones desservies par J2L Print",
      intro: [
        `J2L Print est une imprimerie en ligne : votre commande se configure sur le site, se fabrique chez nos imprimeurs partenaires et se livre à l'adresse de votre choix, en France métropolitaine.`,
        `Cet annuaire regroupe l'ensemble des zones pour lesquelles nous avons préparé une page dédiée : ${geo.regions.length} régions, ${geo.departments.length} départements et ${geo.cities.length} villes. Votre commune ne figure pas dans la liste ? Nous livrons malgré tout l'ensemble du territoire : demandez un devis.`,
      ],
      breadcrumb: zoneCrumb,
      visual: {
        image: "/seo/hero-livraison.jpg",
        imageAlt: "Livraison des commandes J2L Print en France",
        keywords: ["imprimerie en ligne France", "impression livrée en France", "imprimeur en ligne"],
      },
      sections: [
        {
          heading: "Comment fonctionne la livraison",
          bullets: [
            "Configuration et demande de devis en ligne, sans déplacement.",
            "Fabrication chez nos imprimeurs partenaires selon le support choisi.",
            "Livraison à l'adresse de votre choix en France métropolitaine.",
            "Délai indiqué pendant la configuration, avant validation de la commande.",
          ],
        },
      ],
      cta: { label: "Demander un devis", path: "/#devis" },
      internalLinks: [
        { heading: "Nos univers", links: CATEGORY_SLUGS.map((s) => ({ label: CATEGORY_CONTENT[s].name, path: `/categorie/${s}` })) },
        ...regionGroups,
      ],
      jsonLd: [
        breadcrumbLd(zoneCrumb),
        collectionPageLd({
          name: "Zones desservies par J2L Print",
          description: "Régions, départements et villes couverts par l'imprimerie en ligne J2L Print.",
          path: "/imprimerie",
          items: geo.regions.map((r) => ({ name: r.name, path: `/region/${r.slug}` })),
        }),
      ],
      ogType: "website",
      keywords: SITE_KEYWORDS,
    });
  }

  // ── Cities ──
  for (const gc of geo.cities) {
    const profile = CITY_PROFILES[gc.slug];
    const neighbors: NeighborRef[] = (gc.nearbyCitySlugs || [])
      .filter((s) => cityBySlug.has(s))
      .slice(0, 6)
      .map((s) => ({ name: cityBySlug.get(s)!.name, slug: s }));
    const gen: GenCity = {
      name: gc.name,
      slug: gc.slug,
      cp: gc.postalCodes[0] || "",
      department: gc.departmentName,
      departmentSlug: gc.departmentSlug,
      region: gc.regionName,
      regionSlug: gc.regionSlug,
      neighbors,
      population: (localFacts.cities as Record<string, number>)[gc.slug],
      economy: profile?.economy,
      sectors: profile?.sectors,
      audiences: profile?.audiences,
      events: profile?.events,
    };
    const copy = cityCopy(gen);
    const hero = heroAt(cityHero.get(gc.slug) ?? cityHeroIndex(cityArchetype(gen), seedOf(gc.slug)));
    const crumb = dedupeCrumb([
      home,
      { name: "Zones desservies", path: "/imprimerie" },
      { name: gc.regionName, path: `/region/${gc.regionSlug}` },
      { name: gc.departmentName, path: `/departement/${gc.departmentSlug}` },
      { name: gc.name, path: `/ville/${gc.slug}` },
    ]);
    const dep = article(gc.departmentName);
    const reg = article(gc.regionName);
    const official = CITY_OFFICIAL[gc.slug];
    const ext: LinkItem[] = [];
    if (official) ext.push({ label: official.label, path: official.url, external: true });
    if (gc.regionSlug === "grand-est") ext.push(CCI_GRAND_EST);

    pages.push({
      path: `/ville/${gc.slug}`,
      title: fitTitle(gc.name, [
        copy.title,
        `Imprimeur en ligne à ${gc.name}${gen.cp ? ` (${gen.cp})` : ""} | J2L Print`,
        `Impression à ${gc.name}${gen.cp ? ` (${gen.cp})` : ""} | J2L Print`,
      ], 60),
      description: copy.description,
      h1: copy.h1,
      hero: {
        image: hero.file,
        imageAlt: `${hero.alt} — livraison à ${gc.name}`,
        eyebrow: copy.heroEyebrow,
        tagline: copy.heroTagline,
        ctas: [
          { label: copy.ctaLabel, path: "/catalogue", variant: "primary" },
          { label: "Demander un devis", path: "/#devis", variant: "secondary" },
        ],
      },
      intro: copy.intro,
      breadcrumb: crumb,
      sections: [
        ...copy.sections,
        { heading: `Professionnels accompagnés à ${gc.name}${gc.departmentCode ? ` (${gc.departmentName}, ${gc.departmentCode})` : ""}`, bullets: geoSectorBullets(gc.name, seedOf(gc.slug), 8) },
        { heading: `Occasions fréquentes à ${gc.name}`, bullets: geoEventBullets(gc.name, seedOf(gc.slug), 5) },
      ],
      productGrid: { heading: copy.productGridHeading, intro: copy.productGridIntro, cards: PRODUCT_CARDS },
      cta: { label: copy.ctaLabel, path: "/catalogue" },
      faq: copy.faq,
      internalLinks: [
        ...(neighbors.length
          ? [{ heading: "Villes proches desservies", links: neighbors.map((n) => ({ label: n.name, path: `/ville/${n.slug}` })) }]
          : []),
        { heading: "Nos univers d'impression", links: variedCats() },
        { heading: "Nos services", links: variedServices() },
        {
          heading: "Votre territoire",
          links: [
            { label: `Impression ${dep.dans}`, path: `/departement/${gc.departmentSlug}` },
            { label: `Impression ${reg.dans}`, path: `/region/${gc.regionSlug}` },
          ],
        },
        ecoGroup(seedOf(gc.slug), 2),
        { heading: "Passez à l'action", links: actionLinks },
      ],
      ...(ext.length ? { externalLinks: ext } : {}),
      jsonLd: [
        breadcrumbLd(crumb),
        webPageLd({ name: `Impression à ${gc.name}`, description: `Impression en ligne livrée à ${gc.name}.`, path: `/ville/${gc.slug}` }),
        serviceLd({ name: `Impression pour les professionnels à ${gc.name}`, description: `Impression en ligne avec livraison à ${gc.name} et ${dep.dans}.`, areaServed: gc.name }),
        faqLd(copy.faq),
      ],
      keywords: cityKeywords(gc.name, { department: gc.departmentName, code: (gc as any).departmentCode, region: gc.regionName }),
    });
  }

  // ── Departments ──
  for (const gd of geo.departments) {
    const dp = DEPT_PROFILES[gd.slug];
    const cityLinks = gd.citySlugs
      .filter((s) => cityBySlug.has(s))
      .map((s) => ({ label: cityBySlug.get(s)!.name, path: `/ville/${s}` }));
    const gen: GenDept = {
      name: gd.name,
      slug: gd.slug,
      code: gd.code,
      region: gd.regionName,
      regionSlug: gd.regionSlug,
      cityNames: cityLinks.map((l) => l.label),
      economy: dp?.economy,
      sectors: dp?.sectors,
      facts: deptFacts(gd.code),
    };
    const copy = deptCopy(gen);
    const hero = heroAt(deptHeroIndex(seedOf(gd.slug)));
    const crumb = [
      home,
      { name: "Zones desservies", path: "/imprimerie" },
      { name: gd.regionName, path: `/region/${gd.regionSlug}` },
      { name: gd.name, path: `/departement/${gd.slug}` },
    ];
    const neighborDepts = (gd.neighborDepartmentSlugs || [])
      .filter((s) => deptBySlug.has(s))
      .map((s) => ({ label: deptBySlug.get(s)!.name, path: `/departement/${s}` }));
    const reg = article(gd.regionName);
    // Les autres départements de la région sont listés à part : ils ne sont pas tous limitrophes.
    const otherRegionDepts = geo.departments
      .filter((o) => o.regionSlug === gd.regionSlug && o.slug !== gd.slug && !(gd.neighborDepartmentSlugs || []).includes(o.slug))
      .map((o) => ({ label: o.name, path: `/departement/${o.slug}` }));
    const official = DEPT_OFFICIAL[gd.slug];
    const ext: LinkItem[] = [];
    if (official) ext.push({ label: official.label, path: official.url, external: true });
    if (gd.regionSlug === "grand-est") ext.push(CCI_GRAND_EST);

    pages.push({
      path: `/departement/${gd.slug}`,
      title: fitTitle(gd.name, [
        copy.title,
        `Imprimeur ${gd.code ? `(${gd.code}) ` : ""}${gd.name} | J2L Print`,
        `Impression ${gd.name} | J2L Print`,
      ], 60),
      description: copy.description,
      h1: copy.h1,
      hero: {
        image: hero.file,
        imageAlt: `${hero.alt} — livraison ${article(gd.name).dans}`,
        eyebrow: copy.heroEyebrow,
        tagline: copy.heroTagline,
        ctas: [
          { label: copy.ctaLabel, path: "/catalogue", variant: "primary" },
          { label: "Demander un devis", path: "/#devis", variant: "secondary" },
        ],
      },
      intro: copy.intro,
      breadcrumb: crumb,
      sections: [
        ...copy.sections,
        { heading: `Professionnels accompagnés ${article(gd.name).dans}${gd.code ? ` (${gd.code})` : ""}`, bullets: zoneSectorBullets(article(gd.name).dans, seedOf(gd.slug), 8) },
        { heading: `Occasions fréquentes ${article(gd.name).dans}`, bullets: zoneEventBullets(article(gd.name).dans, seedOf(gd.slug), 5) },
      ],
      productGrid: { heading: copy.productGridHeading, intro: copy.productGridIntro, cards: PRODUCT_CARDS },
      cta: { label: copy.ctaLabel, path: "/catalogue" },
      faq: copy.faq,
      internalLinks: [
        ...(cityLinks.length ? [{ heading: "Villes du département", links: cityLinks }] : []),
        ...(neighborDepts.length ? [{ heading: "Départements limitrophes", links: neighborDepts }] : []),
        ...(otherRegionDepts.length ? [{ heading: `Autres départements ${reg.de}`, links: otherRegionDepts }] : []),
        { heading: "Votre région", links: [{ label: `Impression ${reg.dans}`, path: `/region/${gd.regionSlug}` }] },
        { heading: "Nos univers d'impression", links: variedCats() },
        { heading: "Nos services", links: variedServices() },
        ecoGroup(seedOf(gd.slug), 3),
        { heading: "Passez à l'action", links: actionLinks },
      ],
      ...(ext.length ? { externalLinks: ext } : {}),
      jsonLd: [
        breadcrumbLd(crumb),
        webPageLd({ name: `Impression ${article(gd.name).dans}`, description: `Impression en ligne livrée ${article(gd.name).dans}.`, path: `/departement/${gd.slug}` }),
        serviceLd({ name: `Impression ${article(gd.name).dans}`, description: `Impression en ligne avec livraison ${article(gd.name).dans}.`, areaServed: gd.name }),
        faqLd(copy.faq),
      ],
      keywords: deptKeywords(gd.name, article(gd.name).dans, gd.code),
    });
  }

  // ── Regions ──
  for (const gr of geo.regions) {
    const deptLinks = gr.departmentSlugs
      .filter((s) => deptBySlug.has(s))
      .map((s) => ({ label: deptBySlug.get(s)!.name, path: `/departement/${s}` }));
    const regionCities = geo.cities.filter((c) => c.regionSlug === gr.slug);
    const cityLinks = regionCities.slice(0, 24).map((c) => ({ label: c.name, path: `/ville/${c.slug}` }));
    const gen: GenRegion = {
      name: gr.name,
      slug: gr.slug,
      departmentNames: deptLinks.map((l) => l.label),
      cityNames: regionCities.map((c) => c.name),
    };
    const copy = regionCopy(gen);
    const hero = heroAt(regionHeroIndex(seedOf(gr.slug)));
    const art = article(gr.name);
    const crumb = [
      home,
      { name: "Zones desservies", path: "/imprimerie" },
      { name: gr.name, path: `/region/${gr.slug}` },
    ];

    pages.push({
      path: `/region/${gr.slug}`,
      title: fitTitle(gr.name, [
        copy.title,
        `Imprimeur en ligne ${gr.name} | J2L Print`,
        `Impression ${gr.name} | J2L Print`,
      ], 60),
      description: copy.description,
      h1: copy.h1,
      hero: {
        image: hero.file,
        imageAlt: `${hero.alt} — livraison ${art.dans}`,
        eyebrow: copy.heroEyebrow,
        tagline: copy.heroTagline,
        ctas: [
          { label: copy.ctaLabel, path: "/catalogue", variant: "primary" },
          { label: "Demander un devis", path: "/#devis", variant: "secondary" },
        ],
      },
      intro: copy.intro,
      breadcrumb: crumb,
      sections: [
        ...copy.sections,
        { heading: `Professionnels accompagnés ${art.dans}`, bullets: zoneSectorBullets(art.dans, seedOf(gr.slug), 8) },
        { heading: `Occasions fréquentes ${art.dans}`, bullets: zoneEventBullets(art.dans, seedOf(gr.slug), 5) },
      ],
      productGrid: { heading: copy.productGridHeading, intro: copy.productGridIntro, cards: PRODUCT_CARDS },
      cta: { label: copy.ctaLabel, path: "/catalogue" },
      faq: copy.faq,
      internalLinks: [
        ...(deptLinks.length ? [{ heading: "Départements de la région", links: deptLinks }] : []),
        ...(cityLinks.length ? [{ heading: "Villes desservies", links: cityLinks }] : []),
        { heading: "Nos univers d'impression", links: variedCats() },
        { heading: "Nos services", links: variedServices() },
        ecoGroup(seedOf(gr.slug), J2L_ECOSYSTEM.length),
        { heading: "Passez à l'action", links: actionLinks },
      ],
      jsonLd: [
        breadcrumbLd(crumb),
        collectionPageLd({
          name: `Impression ${art.dans}`,
          description: copy.description,
          path: `/region/${gr.slug}`,
          items: deptLinks.map((l) => ({ name: l.label, path: l.path })),
        }),
        serviceLd({ name: `Impression ${art.dans}`, description: `Impression en ligne avec livraison ${art.dans}.`, areaServed: gr.name }),
        faqLd(copy.faq),
      ],
      keywords: regionKeywords(gr.name, art.dans),
    });
  }


  return pages;
}
