// Local SEO pages: (ville | département | région) × (8 univers + 12 produits phares).
// Built from the REAL generated catalogue (pages.json categories + products.json
// fiches issued from the Print.com API) and the national geo reference.
// Never changes product URLs, prices, API or existing redirects.
import type { SeoPage, ProductCard, FaqItem, LinkItem } from "../../src/seo/types";
import { article } from "../../src/seo/content/fr";
import { seedOf } from "../../src/seo/content/geo-cities";
import { breadcrumbLd, serviceLd, webPageLd, faqLd } from "../../src/seo/schema";
import { loadGeo } from "./geo-data";

export type LocalScope = "ville" | "departement" | "region";

interface Offer {
  slug: string;          // local URL segment
  kind: "cat" | "product";
  ref: string;           // /categorie/x or /products/x
  label: string;         // plural label used in H1 ("Flyers")
  noun: string;          // bare noun phrase with the correct number
  search: string;        // phrase after "Vous cherchez"
  possessive: string;    // phrase after "vos/votre"
  definite: string;      // phrase after "Livrez-vous"
  configured: string;    // gender/number-aware past participle
  printed: string;
  delivered: string;
  available: string;
}

export const LOCAL_OFFERS: Offer[] = [
  { slug: "impression-papier", kind: "cat", ref: "/categorie/impression-papier", label: "Impression papier", noun: "impressions papier", search: "des impressions papier", possessive: "vos impressions papier", definite: "les impressions papier", configured: "configurées", printed: "imprimées", delivered: "livrées", available: "disponibles" },
  { slug: "publicite-exterieure", kind: "cat", ref: "/categorie/publicite-exterieure", label: "Publicité extérieure", noun: "publicité extérieure", search: "de la publicité extérieure", possessive: "votre publicité extérieure", definite: "la publicité extérieure", configured: "configurée", printed: "imprimée", delivered: "livrée", available: "disponible" },
  { slug: "publicite-interieure-plv", kind: "cat", ref: "/categorie/publicite-interieure", label: "Publicité intérieure et PLV", noun: "supports de PLV et de publicité intérieure", search: "des supports de PLV et de publicité intérieure", possessive: "vos supports de PLV et de publicité intérieure", definite: "les supports de PLV et de publicité intérieure", configured: "configurés", printed: "imprimés", delivered: "livrés", available: "disponibles" },
  { slug: "etiquettes-stickers", kind: "cat", ref: "/categorie/etiquettes-stickers", label: "Étiquettes et stickers", noun: "étiquettes et stickers", search: "des étiquettes et stickers", possessive: "vos étiquettes et stickers", definite: "les étiquettes et stickers", configured: "configurés", printed: "imprimés", delivered: "livrés", available: "disponibles" },
  { slug: "emballages-sacs", kind: "cat", ref: "/categorie/emballages-sacs", label: "Emballages et sacs personnalisés", noun: "emballages et sacs personnalisés", search: "des emballages et sacs personnalisés", possessive: "vos emballages et sacs personnalisés", definite: "les emballages et sacs personnalisés", configured: "configurés", printed: "imprimés", delivered: "livrés", available: "disponibles" },
  { slug: "objets-publicitaires", kind: "cat", ref: "/categorie/objets-publicitaires-cadeaux", label: "Objets publicitaires", noun: "objets publicitaires", search: "des objets publicitaires", possessive: "vos objets publicitaires", definite: "les objets publicitaires", configured: "configurés", printed: "imprimés", delivered: "livrés", available: "disponibles" },
  { slug: "textiles-personnalises", kind: "cat", ref: "/categorie/textiles-accessoires", label: "Textiles personnalisés", noun: "textiles personnalisés", search: "des textiles personnalisés", possessive: "vos textiles personnalisés", definite: "les textiles personnalisés", configured: "configurés", printed: "imprimés", delivered: "livrés", available: "disponibles" },
  { slug: "panneaux-baches-grand-format", kind: "cat", ref: "/categorie/panneaux-baches-vinyles-toiles", label: "Panneaux et bâches grand format", noun: "panneaux et bâches grand format", search: "des panneaux et bâches grand format", possessive: "vos panneaux et bâches grand format", definite: "les panneaux et bâches grand format", configured: "configurés", printed: "imprimés", delivered: "livrés", available: "disponibles" },
  { slug: "flyers", kind: "product", ref: "/products/flyers", label: "Flyers", noun: "flyers", search: "des flyers", possessive: "vos flyers", definite: "les flyers", configured: "configurés", printed: "imprimés", delivered: "livrés", available: "disponibles" },
  { slug: "cartes-de-visite", kind: "product", ref: "/products/businesscards", label: "Cartes de visite", noun: "cartes de visite", search: "des cartes de visite", possessive: "vos cartes de visite", definite: "les cartes de visite", configured: "configurées", printed: "imprimées", delivered: "livrées", available: "disponibles" },
  { slug: "depliants", kind: "product", ref: "/products/folders", label: "Dépliants", noun: "dépliants", search: "des dépliants", possessive: "vos dépliants", definite: "les dépliants", configured: "configurés", printed: "imprimés", delivered: "livrés", available: "disponibles" },
  { slug: "affiches", kind: "product", ref: "/products/posters", label: "Affiches", noun: "affiches", search: "des affiches", possessive: "vos affiches", definite: "les affiches", configured: "configurées", printed: "imprimées", delivered: "livrées", available: "disponibles" },
  { slug: "brochures", kind: "product", ref: "/products/stapled-magazines", label: "Brochures", noun: "brochures", search: "des brochures", possessive: "vos brochures", definite: "les brochures", configured: "configurées", printed: "imprimées", delivered: "livrées", available: "disponibles" },
  { slug: "papier-en-tete", kind: "product", ref: "/products/printed-letterheads", label: "Papier à en-tête", noun: "papier à en-tête", search: "du papier à en-tête", possessive: "votre papier à en-tête", definite: "le papier à en-tête", configured: "configuré", printed: "imprimé", delivered: "livré", available: "disponible" },
  { slug: "stickers", kind: "product", ref: "/products/stickers", label: "Stickers", noun: "stickers", search: "des stickers", possessive: "vos stickers", definite: "les stickers", configured: "configurés", printed: "imprimés", delivered: "livrés", available: "disponibles" },
  { slug: "baches-publicitaires", kind: "product", ref: "/products/banners", label: "Bâches publicitaires", noun: "bâches publicitaires", search: "des bâches publicitaires", possessive: "vos bâches publicitaires", definite: "les bâches publicitaires", configured: "configurées", printed: "imprimées", delivered: "livrées", available: "disponibles" },
  { slug: "roll-up", kind: "product", ref: "/products/roller-banners", label: "Roll-up", noun: "roll-up", search: "des roll-up", possessive: "vos roll-up", definite: "les roll-up", configured: "configurés", printed: "imprimés", delivered: "livrés", available: "disponibles" },
  { slug: "beach-flags", kind: "product", ref: "/products/beachflags", label: "Beach flags", noun: "beach flags", search: "des beach flags", possessive: "vos beach flags", definite: "les beach flags", configured: "configurés", printed: "imprimés", delivered: "livrés", available: "disponibles" },
  { slug: "sacs-en-toile", kind: "product", ref: "/products/canvas-tote-bags", label: "Sacs en toile personnalisés", noun: "sacs en toile personnalisés", search: "des sacs en toile personnalisés", possessive: "vos sacs en toile personnalisés", definite: "les sacs en toile personnalisés", configured: "configurés", printed: "imprimés", delivered: "livrés", available: "disponibles" },
  { slug: "mugs-personnalises", kind: "product", ref: "/products/mugs", label: "Mugs personnalisés", noun: "mugs personnalisés", search: "des mugs personnalisés", possessive: "vos mugs personnalisés", definite: "les mugs personnalisés", configured: "configurés", printed: "imprimés", delivered: "livrés", available: "disponibles" },
];

/**
 * Requêtes fournies par le client, rattachées à l'univers local où le produit
 * existe réellement. Une phrase par offre, placée avant la phrase de livraison du 2e paragraphe.
 */
export const LOCAL_KEYWORDS: Record<string, string> = {
  "impression-papier": "Carte de visite, pochette à rabats, affiche commerciale ou notes adhésives repositionnables figurent parmi les supports proposés.",
  "etiquettes-stickers": "Sticker personnalisé, autocollant ou étiquette en rouleau : chaque référence se configure en ligne.",
  "stickers": "Le sticker personnalisé se décline du format A7 au format A4.",
  "textiles-personnalises": "T-shirt personnalisé, sweat personnalisé, polo personnalisé ou veste softshell : le marquage proposé figure sur chaque fiche.",
  "objets-publicitaires": "Tampon personnalisé, éventail personnalisé, mug ou stylo avec logo font partie des références proposées.",
  "publicite-interieure-plv": "Photocall personnalisé, roll-up et lettres découpées pour enseigne complètent l'offre.",
  "panneaux-baches-grand-format": "Panneau alvéolaire en polypropylène, panneau Dibond et bâche publicitaire sont disponibles.",
  "cartes-de-visite": "La carte de visite personnalisée s'imprime en recto ou recto verso, avec pelliculage brillant ou mat.",
  "affiches": "Affiche commerciale, affiche événementielle ou affiche électorale : une même fiche, plusieurs formats.",
};

const pick = <T,>(arr: T[], seed: number, i = 0): T => arr[(seed + i) % arr.length];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const trunc = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).replace(/[\s,;:–-]+\S*$/, "") + "…");

function specOf(p: SeoPage): string {
  // "Flyer à imprimer : formats A5, A4…. Tarif sur devis…" -> "formats A5, A4…"
  const m = (p.description || "").match(/:\s*(.+?)\.\s*Prix/);
  return m ? m[1].trim() : "";
}

/** Description courte d'une fiche dans une liste locale (110 caractères). */
export function localCardDescription(p: Pick<SeoPage, "description">): string {
  const spec = specOf(p as SeoPage);
  return trunc(spec ? cap(spec) : p.description, 110);
}

import localFacts from "../../src/seo/data/local-facts.json";
import { roundedPopulation, territorySubject } from "../../src/seo/content/geo-cities";

interface Place {
  scope: LocalScope; slug: string; name: string;
  where: string;          // "à Saint-Lô" | "dans la Manche" | "en Normandie"
  from: string;           // "depuis Saint-Lô" | "depuis la Manche" | "depuis la Normandie"
  code?: string; cp?: string;
  crumb: { name: string; path: string }[];
  up: LinkItem[];         // parent territories
  siblings: { slug: string; name: string }[];
  served: { slug: string; name: string; scope: LocalScope }[]; // vraies zones rattachées
  fact?: string;          // donnée géographique réelle propre au lieu
}

function fromArticle(name: string): string {
  return article(name).de
    .replace(/^de l'/, "depuis l'")
    .replace(/^de la /, "depuis la ")
    .replace(/^du /, "depuis le ")
    .replace(/^des /, "depuis les ")
    .replace(/^de /, "depuis ")
    .replace(/^d'/, "depuis ");
}

export function buildLocalPages(pages: Record<string, SeoPage>, products: Record<string, SeoPage>): SeoPage[] {
  const geo = loadGeo();
  const home = { name: "Accueil", path: "/" };
  const zones = { name: "Zones desservies", path: "/imprimerie" };
  const deptBySlug = new Map(geo.departments.map((d) => [d.slug, d]));
  const cityBySlug = new Map(geo.cities.map((c) => [c.slug, c]));
  const places: Place[] = [];

  for (const c of geo.cities) {
    const d = deptBySlug.get(c.departmentSlug);
    places.push({
      scope: "ville", slug: c.slug, name: c.name, where: `à ${c.name}`, from: `depuis ${c.name}`, cp: c.postalCodes[0], code: c.departmentCode,
      crumb: [home, zones, { name: c.regionName, path: `/region/${c.regionSlug}` }, { name: c.departmentName, path: `/departement/${c.departmentSlug}` }, { name: c.name, path: `/ville/${c.slug}` }],
      up: [
        { label: `Imprimerie à ${c.name}`, path: `/ville/${c.slug}` },
        { label: `Impression ${article(c.departmentName).dans}`, path: `/departement/${c.departmentSlug}` },
        { label: `Impression ${article(c.regionName).dans}`, path: `/region/${c.regionSlug}` },
      ],
      siblings: (c.nearbyCitySlugs || []).filter((s) => cityBySlug.has(s)).slice(0, 5).map((s) => ({ slug: s, name: cityBySlug.get(s)!.name })),
      served: [],
      fact: `${c.name}${c.postalCodes.length ? ` (${c.postalCodes.slice(0, 3).join(", ")})` : ""} se situe ${article(c.departmentName).dans} (${c.departmentCode}), en ${c.regionName}.`,
    });
    void d;
  }
  for (const d of geo.departments) {
    places.push({
      scope: "departement", slug: d.slug, name: d.name, where: article(d.name).dans.startsWith("à ") ? `${article(d.name).dans} (${d.code})` : article(d.name).dans, from: fromArticle(d.name), code: d.code,
      crumb: [home, zones, { name: d.regionName, path: `/region/${d.regionSlug}` }, { name: d.name, path: `/departement/${d.slug}` }],
      up: [
        { label: `Imprimerie ${article(d.name).dans}`, path: `/departement/${d.slug}` },
        { label: `Impression ${article(d.regionName).dans}`, path: `/region/${d.regionSlug}` },
        ...d.citySlugs.filter((s) => cityBySlug.has(s)).slice(0, 3).map((s) => ({ label: `Imprimerie à ${cityBySlug.get(s)!.name}`, path: `/ville/${s}` })),
      ],
      siblings: (d.neighborDepartmentSlugs || []).filter((s) => deptBySlug.has(s)).slice(0, 5).map((s) => ({ slug: s, name: deptBySlug.get(s)!.name })),
      served: d.citySlugs.filter((s) => cityBySlug.has(s)).map((s) => ({ slug: s, name: cityBySlug.get(s)!.name, scope: "ville" as LocalScope })),
      fact: (() => {
        const f = (localFacts.departments as Record<string, { prefecture: string; population: number; communes: number }>)[d.code];
        const subject = territorySubject(d.name);
        return f ? `${subject} (${d.code}) ${subject.startsWith("Les ") ? "comptent" : "compte"} environ ${roundedPopulation(f.population)} habitants dans ${f.communes} commune${f.communes > 1 ? "s" : ""}. La préfecture est ${f.prefecture}.` : undefined;
      })(),
    });
  }
  for (const r of geo.regions) {
    places.push({
      scope: "region", slug: r.slug, name: r.name, where: article(r.name).dans, from: fromArticle(r.name),
      crumb: [home, zones, { name: r.name, path: `/region/${r.slug}` }],
      up: [
        { label: `Imprimerie ${article(r.name).dans}`, path: `/region/${r.slug}` },
        ...r.departmentSlugs.filter((s) => deptBySlug.has(s)).slice(0, 4).map((s) => ({ label: `Impression ${article(deptBySlug.get(s)!.name).dans}`, path: `/departement/${s}` })),
      ],
      siblings: geo.regions.filter((x) => x.slug !== r.slug).slice(0, 0).map((x) => ({ slug: x.slug, name: x.name })),
      fact: `${r.name} comprend ${r.departmentSlugs.length} départements : ${r.departmentSlugs.map((slug) => deptBySlug.get(slug)?.name).filter(Boolean).join(", ")}.`,
      served: r.departmentSlugs.filter((s) => deptBySlug.has(s)).map((s) => ({ slug: s, name: deptBySlug.get(s)!.name, scope: "departement" as LocalScope })),
    });
  }

  const out: SeoPage[] = [];
  const offers = LOCAL_OFFERS.filter((o) => (o.kind === "cat" ? pages[o.ref] : products[o.ref]));

  for (const pl of places) {
    for (const o of offers) {
      const src = o.kind === "cat" ? pages[o.ref] : products[o.ref];
      const seed = seedOf(`${pl.scope}/${pl.slug}/${o.slug}`);
      const path = `/${pl.scope}/${pl.slug}/${o.slug}`;
      const h1 = `${o.label} ${pl.where}`;
      const loc = pl.scope === "ville" && pl.cp ? `${pl.name} (${pl.cp})` : pl.code && pl.scope === "departement" ? `${pl.name} (${pl.code})` : pl.name;

      // Real catalogue data
      let cards: ProductCard[] = [];
      let facts = "";
      let subs: string[] = [];
      let image = "/seo/hero-flyers.jpg";
      if (o.kind === "cat") {
        // Produits phares de l'univers d'abord, puis rotation stable parmi les
        // autres produits réels de la catégorie (évite 9 760 grilles identiques).
        // Tous les produits réels rattachés à la catégorie (fil d'Ariane), à défaut la grille de la catégorie.
        const inCat = Object.values(products).filter((pp) => (pp.breadcrumb || []).some((b) => b.path === o.ref || b.path.startsWith(o.ref + "/")))
          .map((pp) => ({ label: pp.h1, path: pp.path, icon: "FileText", description: localCardDescription(pp) }) as ProductCard);
        const all = inCat.length >= 6 ? inCat : src.productGrid?.cards || [];
        const flagship = new Set(LOCAL_OFFERS.filter((x) => x.kind === "product").map((x) => x.ref));
        const top = all.filter((c) => flagship.has(c.path));
        const rest = all.filter((c) => !flagship.has(c.path)).sort((a, b) => seedOf(seed + a.path) - seedOf(seed + b.path));
        cards = [...top, ...rest].slice(0, 6);
        subs = ((src.internalLinks || []).find((g) => g.heading === "Sous-catégories")?.links || []).map((l) => l.label);
        facts = subs.length ? `L'univers couvre notamment : ${subs.slice(0, 5).join(", ").toLowerCase()}.` : "";
        image = src.visual?.image || src.hero?.image || image;
      } else {
        const spec = specOf(src);
        facts = spec ? `Options disponibles pour ${src.h1.toLowerCase()} : ${spec}.` : "";
        const rel = (src.internalLinks || []).find((g) => g.heading === "Produits complémentaires")?.links || [];
        cards = [
          { label: src.h1, path: o.ref, icon: "FileText", description: localCardDescription(src) },
          ...rel.slice(0, 5).map((l) => {
            const rp = products[l.path];
            return { label: l.label, path: l.path, icon: "FileText", description: rp ? localCardDescription(rp) : "Produit à configurer en ligne." };
          }),
        ];
        image = src.ogImage || image;
      }

      const openers = [
        `Vous cherchez ${o.search} ${pl.where} ? J2L Print vous permet de préparer votre configuration en ligne puis de demander votre devis, avant l'envoi de vos fichiers.`,
        `Pour ${o.possessive} ${pl.where}, J2L Print réunit sur une même page la configuration, la demande de devis et la vérification de vos fichiers par notre équipe.`,
        `Préparez ${o.possessive} ${pl.from} : choisissez format, quantité et finitions, puis demandez votre devis personnalisé.`,
      ];
      const deliver = [
        `Les commandes sont fabriquées par nos partenaires d'impression puis livrées ${pl.where}, au bureau comme sur un lieu d'événement.`,
        `La livraison se fait directement ${pl.where} ; les délais estimés s'affichent avant validation de votre demande.`,
        `Nous expédions ${pl.where} et partout en métropole, avec une estimation de livraison visible pendant la configuration.`,
      ].map((s) => `${s.replace("partout en métropole", "en France métropolitaine")} Les frais de livraison sont calculés automatiquement selon les produits et le code postal, à partir des tarifs Print.com, sans majoration.`);
      const audiences = [
        "commerces, artisans et professions libérales",
        "associations, clubs et collectivités",
        "PME, agences et services communication",
        "restaurants, hôtels et lieux d'accueil",
      ];

      const intro = [pick(openers, seed), [pl.fact, facts, LOCAL_KEYWORDS[o.slug], pick(deliver, seed, 1)].filter(Boolean).join(" ")];
      const sections = [
        {
          heading: `Pourquoi demander un devis pour ${o.possessive} ${pl.where}`,
          bullets: [
            "Tarif définitif communiqué sur devis",
            "Contrôle de vos fichiers avant impression",
            `Livraison ${pl.where}`,
            `Adapté aux ${pick(audiences, seed)}`,
          ],
        },
        {
          heading: `Comment demander un devis ${pl.from}`,
          paragraphs: [
            `Ouvrez la fiche ${o.kind === "cat" ? "d'un produit de l'univers" : "produit"}, sélectionnez vos options puis ajoutez-la à votre demande. Notre équipe vérifie la configuration et vos fichiers, puis vous répond sous 48 heures ouvrées.`,
          ],
        },
      ];
      const faq: FaqItem[] = [
        { q: `Livrez-vous ${o.definite} ${pl.where} ?`, a: `Oui, nous livrons ${pl.where}. Le délai estimé s'affiche pendant la configuration, selon les options choisies.` },
        { q: `Comment connaître le prix de ${o.possessive} ?`, a: `Configurez votre produit en ligne puis demandez votre devis : le tarif définitif vous est communiqué selon la configuration et la quantité choisies.` },
        { q: `Puis-je envoyer mon propre fichier ?`, a: `Oui. Après votre demande de devis, notre équipe vous contacte pour récupérer et vérifier votre fichier avant impression. Une conception de maquette est aussi proposée.` },
      ];

      const siblings: LinkItem[] = pl.siblings.map((s) => ({ label: `${o.label} ${pl.scope === "ville" ? `à ${s.name}` : article(s.name).dans}`, path: `/${pl.scope}/${s.slug}/${o.slug}` }));
      const otherOffers: LinkItem[] = offers.filter((x) => x.slug !== o.slug).sort((a, b) => seedOf(seed + a.slug) - seedOf(seed + b.slug)).slice(0, 6)
        .map((x) => ({ label: `${x.label} ${pl.where}`, path: `/${pl.scope}/${pl.slug}/${x.slug}` }));
      const catLink: LinkItem[] = o.kind === "cat"
        ? [{ label: pages[o.ref].breadcrumb.at(-1)?.name || o.label, path: o.ref }]
        : [{ label: src.h1, path: o.ref }, ...(src.breadcrumb || []).filter((b) => b.path.startsWith("/categorie/")).slice(0, 2).map((b) => ({ label: b.name, path: b.path }))];

      const crumb = [...pl.crumb, { name: o.label, path }];
      // Intention commerciale explicite (« impression de … ») pour les supports
      // imprimés ; H1 inchangé.
      const PRINT = new Set(["flyers", "cartes-de-visite", "depliants", "affiches", "brochures", "papier-en-tete", "stickers", "baches-publicitaires", "roll-up", "beach-flags", "impression-papier", "etiquettes-stickers", "panneaux-baches-grand-format"]);
      const commercial = PRINT.has(o.slug) && o.slug !== "impression-papier" ? `Impression ${/^[aeéiouh]/i.test(o.noun) ? "d'" : "de "}${o.noun} ${pl.where}` : h1;
      // Libellé court réservé aux rares lieux dont le nom dépasse la limite.
      const SHORT: Record<string, string> = { "emballages-sacs": "Emballages personnalisés", "panneaux-baches-grand-format": "Panneaux et bâches" };
      const shortH1 = SHORT[o.slug] ? `${SHORT[o.slug]} ${pl.where}` : h1;
      const title = [`${commercial} | J2L Print`, `${h1} – J2L Print`, commercial, h1, shortH1].find((t) => t.length <= 60) || shortH1;
      const tail = o.kind === "cat" ? `${cards.length} produits réels à configurer.` : "Fichiers vérifiés avant impression.";
      const description = trunc(`${o.label} ${pl.where}${pl.scope === "ville" && pl.cp ? ` (${pl.cp})` : ""} : configuration en ligne, tarif sur devis et livraison ${pl.where}. ${tail}`, 158);

      out.push({
        path,
        title,
        description,
        h1,
        hero: {
          image, imageAlt: `${o.label} ${o.printed} – livraison ${pl.where}`,
          eyebrow: `Livraison ${pl.where}`,
          tagline: `${cap(o.noun)} ${o.configured} en ligne et ${o.delivered} ${pl.where}.`,
          ctas: [
            { label: o.kind === "cat" ? "Voir les produits" : "Configurer et demander un devis", path: o.ref, variant: "primary" },
            { label: "Demander un devis", path: "/#devis", variant: "secondary" },
          ],
        },
        intro,
        breadcrumb: crumb,
        sections,
        productGrid: { heading: `${o.label} ${o.available} ${pl.where}`, cards },
        cta: { label: o.kind === "cat" ? "Voir les produits" : "Configurer et demander un devis", path: o.ref },
        faq,
        internalLinks: [
          { heading: "Le catalogue", links: catLink },
          { heading: "Votre territoire", links: pl.up },
          ...(siblings.length ? [{ heading: pl.scope === "ville" ? "Villes proches" : "Départements limitrophes", links: siblings }] : []),
          ...(pl.served.length ? [{ heading: pl.scope === "departement" ? `${o.label} dans les villes desservies` : `${o.label} par département`, links: pl.served.map((z) => ({ label: `${o.label} ${z.scope === "ville" ? `à ${z.name}` : article(z.name).dans}`, path: `/${z.scope}/${z.slug}/${o.slug}` })) }] : []),
          { heading: `Autres impressions ${pl.where}`, links: otherOffers },
        ],
        jsonLd: [
          breadcrumbLd(crumb),
          webPageLd({ name: h1, description, path }),
          serviceLd({ name: h1, description: `${cap(o.noun)} ${o.printed} et ${o.delivered} ${pl.where}.`, areaServed: pl.name }),
          faqLd(faq),
        ],
      } as SeoPage);
    }
  }
  return out;
}
