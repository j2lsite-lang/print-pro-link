/**
 * Titre complet d'une page : le nom du site n'est ajouté que si le titre reste
 * dans la limite d'affichage de Google (≈ 60 caractères). Partagé par le HTML
 * prégénéré et par React pour que les deux titres restent identiques.
 */
export const SITE_NAME = "J2L Print";
export const TITLE_MAX = 60;

export function fullTitle(title: string): string {
  if (title.includes(SITE_NAME)) return title;
  const branded = `${title} | ${SITE_NAME}`;
  return branded.length <= TITLE_MAX ? branded : title;
}
