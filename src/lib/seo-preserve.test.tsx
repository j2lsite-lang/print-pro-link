import { expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
it("garde tous les schémas prérendus après chargement et les retire au changement d'adresse", async () => {
  vi.resetModules();
  window.history.replaceState({}, "", "/themes");
  const ld = [{ "@context": "https://schema.org", "@type": "CollectionPage", name: "Thèmes" }, { "@type": "BreadcrumbList", itemListElement: [] }];
  document.head.innerHTML = `<script type="application/ld+json" data-prerendered-ldjson>${JSON.stringify(ld[0])}</script><script type="application/ld+json" data-prerendered-ldjson>${JSON.stringify(ld[1])}</script>`;
  const { useSEO } = await import("@/hooks/useSEO");
  function Page({ title }: { title: string }) { useSEO({ title, description: "Description" }); return null; }
  const container = document.createElement("div"); document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(<Page title="Thèmes" />));
  expect(JSON.parse(document.getElementById("page-json-ld")!.textContent!)).toEqual(ld);
  expect(document.querySelectorAll("script[data-prerendered-ldjson]")).toHaveLength(0);
  window.history.replaceState({}, "", "/cart");
  act(() => root.render(<Page title="Panier de devis" />));
  expect(document.getElementById("page-json-ld")).toBeNull();
  act(() => root.unmount()); container.remove(); vi.resetModules();
});
