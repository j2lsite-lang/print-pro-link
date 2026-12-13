import { normalize } from "../lib/search";

export interface RelatedProductCandidate {
  sku: string;
  name: string;
  topId?: string;
  subcategoryIds: string[];
  family: string | null;
}

/**
 * Select genuinely related catalogue products. Same-family and same-subcategory
 * links come first; an unrelated product from the same top universe is never
 * used merely to fill the block. Pure editorial logic: no prices or API calls.
 */
export function selectRelatedProducts(
  current: RelatedProductCandidate,
  catalog: RelatedProductCandidate[],
  limit = 6,
): RelatedProductCandidate[] {
  // Les menus n'ont pas de second produit de la famille « menu » : le partage
  // de la vaste sous-catégorie Catering ne doit pas proposer des emballages ou
  // de la vaisselle sans rapport. Sélection éditoriale limitée aux imprimés et
  // accessoires de table réellement présents dans le catalogue.
  if (current.sku === "menus") {
    const restaurantSkus = [
      "placemats",
      "beer-mats",
      "paper-coasters",
      "consumption-vouchers",
      "card-sleeve-flipcover",
      "wooden-block-stand",
    ];
    return restaurantSkus
      .map((sku) => catalog.find((candidate) => candidate.sku === sku))
      .filter((candidate): candidate is RelatedProductCandidate => Boolean(candidate))
      .slice(0, limit);
  }

  const generic = new Set(["avec", "pour", "cadre", "support", "supports", "fixation", "accessoire", "accessoires", "personnalise", "personnalisee"]);
  const currentTokens = new Set(normalize(current.name).split(" ").filter((w) => w.length > 3 && !generic.has(w)));
  const scored = catalog
    .filter((candidate) => candidate.sku !== current.sku)
    .map((candidate) => {
      const sharedSubcategory = candidate.subcategoryIds.some((id) => current.subcategoryIds.includes(id));
      const sameFamily = Boolean(current.family && candidate.family === current.family);
      const sameTop = Boolean(current.topId && candidate.topId === current.topId);
      let score = 0;
      if (sameFamily && sharedSubcategory) score = 400;
      else if (sameFamily && sameTop) score = 300;
      else if (sameFamily) score = 200;
      else if (sharedSubcategory) score = 100;
      const lexical = normalize(candidate.name).split(" ").filter((w) => currentTokens.has(w)).length;
      return { candidate, score: score ? score + lexical * 10 : 0, lexical };
    })
    .filter((item) => item.score > 0);
  // For accessories without a semantic family, prefer products sharing a
  // meaningful name token (bâche, roll-up…) over an unrelated frame or kit.
  const lexicalMatches = !current.family && scored.some((item) => item.lexical > 0);
  return scored
    .filter((item) => !lexicalMatches || item.lexical > 0)
    .sort((a, b) => b.score - a.score || a.candidate.name.localeCompare(b.candidate.name, "fr") || a.candidate.sku.localeCompare(b.candidate.sku))
    .slice(0, limit)
    .map((item) => item.candidate);
}
