/** Keep one authoritative element for a metadata key, including prerendered tags. */
export function uniqueHeadElement<T extends HTMLElement>(selector: string, create: () => T): T {
  const elements = Array.from(document.head.querySelectorAll<T>(selector));
  const element = elements.shift() || create();
  elements.forEach((duplicate) => duplicate.remove());
  if (!element.isConnected) document.head.appendChild(element);
  return element;
}

/** Métadonnées prérendues reçues au premier chargement (celles que lit Google). */
export const initialHead = typeof document === "undefined" ? null : {
  path: window.location.pathname,
  title: document.title,
  description: document.querySelector('meta[name="description"]')?.getAttribute("content") || "",
  jsonLd: prerenderedJsonLd(),
};

/** Données structurées prérendues (fiche produit, fil d'Ariane, FAQ), lues avant que la page ne les retire. */
function prerenderedJsonLd(): Record<string, unknown>[] {
  const blocks: Record<string, unknown>[] = [];
  document.querySelectorAll('script[data-prerendered-ldjson]').forEach((el) => {
    try { blocks.push(JSON.parse(el.textContent || "")); } catch { /* bloc illisible : ignoré */ }
  });
  return blocks;
}
