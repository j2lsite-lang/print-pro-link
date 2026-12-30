import type { SeoPage } from "./types";
import { breadcrumbLd, webPageLd } from "./schema";

/** Existing Print.com sample URLs found in Search Console, active but without category mappings. */
export const SAMPLE_CATEGORIES: Record<string, string> = {
  "sign-lookbook": "/categorie/panneaux-baches-vinyles-toiles/lookbooks",
  "banners-sign-lookbook": "/categorie/panneaux-baches-vinyles-toiles/lookbooks",
  "wall-coverings-sign-lookbook": "/categorie/panneaux-baches-vinyles-toiles/lookbooks",
  "rigid-lookbook": "/categorie/panneaux-baches-vinyles-toiles/lookbooks",
  "paper-sign-lookbook": "/categorie/panneaux-baches-vinyles-toiles/lookbooks",
  "print-lookbook": "/categorie/panneaux-baches-vinyles-toiles/lookbooks",
  "special-print-lookbook": "/categorie/panneaux-baches-vinyles-toiles/lookbooks",
};

/** Restore only already-known sample URLs; no price, review or characteristic is fabricated. */
export function unmappedSamplePages(catalog: Map<string, { name: string }>, existing: SeoPage[]): SeoPage[] {
  return Object.entries(SAMPLE_CATEGORIES).filter(([sku]) => catalog.has(sku) && !existing.some(p => p.path === `/products/${sku}`)).map(([sku, category]) => {
    const name = catalog.get(sku)!.name;
    const path = `/products/${sku}`;
    const description = `${name} : consultez les options Print.com disponibles et ajoutez ce produit à votre demande de devis J2L Print.`.slice(0, 160);
    const breadcrumb = [{ name: "Accueil", path: "/" }, { name: "Catalogue", path: "/catalogue" }, { name, path }];
    return {
      path, title: name, description, h1: name,
      intro: [`${name} est une référence active du catalogue Print.com. Consultez ses options dans le configurateur ci-dessus pour préparer votre demande de devis.`],
      breadcrumb,
      sections: [{ heading: "Préparer votre demande de devis", paragraphs: ["Sélectionnez les options proposées par Print.com et ajoutez le produit au panier de devis. Renseignez uniquement votre adresse e-mail : J2L Print vous contacte pour finaliser votre demande."] }],
      internalLinks: [{ heading: "Parcourir les supports associés", links: [{ label: "Voir les produits de cette rubrique", path: category }, { label: "Tout le catalogue", path: "/catalogue" }] }],
      cta: { label: "Demander un devis", path: "/#devis" }, faq: [],
      // WebPage only: no guaranteed observed reference price for these sample sheets.
      jsonLd: [breadcrumbLd(breadcrumb), webPageLd({ name, description, path })],
    };
  });
}
