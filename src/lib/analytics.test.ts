import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const consent = (choice: "granted" | "denied") => {
  localStorage.setItem("j2l_analytics_consent_v1", JSON.stringify({ choice, recordedAt: Date.now() }));
};

const trace = (body: string, ok = true) => ({
  ok,
  text: async () => body,
}) as Response;

async function loadAnalytics() {
  vi.resetModules();
  return import("./analytics");
}

function calls() {
  return (window.dataLayer || []).map((entry) => Array.from(entry as ArrayLike<unknown>));
}

beforeEach(() => {
  localStorage.clear();
  document.cookie = "_ga=; path=/; max-age=0";
  document.querySelectorAll('script[src*="googletagmanager.com/gtag/js"]').forEach((el) => el.remove());
  window.dataLayer = undefined;
  window.gtag = undefined;
  window.__gaInitialized = undefined;
  window.__gaLoading = undefined;
  window.__gaFranceApproved = undefined;
  window.__gaContactClicks = undefined;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GA4 — consentement et France", () => {
  it("ne charge rien sans consentement", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { initAnalytics, trackEvent } = await loadAnalytics();
    await initAnalytics();
    trackEvent("page_view");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.querySelector('script[src*="googletagmanager.com/gtag/js"]')).toBeNull();
    expect(calls()).toHaveLength(0);
  });

  it("ne charge rien après un refus", async () => {
    consent("denied");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { initAnalytics } = await loadAnalytics();
    await initAnalytics();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.querySelector('script[src*="googletagmanager.com/gtag/js"]')).toBeNull();
  });

  it("bloque un visiteur hors France", async () => {
    consent("granted");
    const fetchMock = vi.fn().mockResolvedValue(trace("ip=203.0.113.1\nloc=BE\n"));
    vi.stubGlobal("fetch", fetchMock);
    const { initAnalytics, trackEvent } = await loadAnalytics();
    await initAnalytics();
    trackEvent("search", { search_term: "flyers" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(document.querySelector('script[src*="googletagmanager.com/gtag/js"]')).toBeNull();
    expect(calls()).toHaveLength(0);
  });

  it("bloque aussi un pays indéterminable", async () => {
    consent("granted");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(trace("<html>accueil</html>")));
    const { initAnalytics } = await loadAnalytics();
    await initAnalytics();
    expect(document.querySelector('script[src*="googletagmanager.com/gtag/js"]')).toBeNull();
  });

  it("utilise l’identifiant existant une seule fois pour un visiteur français consentant", async () => {
    consent("granted");
    const fetchMock = vi.fn().mockResolvedValue(trace("ip=203.0.113.1\nloc=FR\n"));
    vi.stubGlobal("fetch", fetchMock);
    const { initAnalytics } = await loadAnalytics();
    await initAnalytics();
    await initAnalytics();
    const scripts = document.querySelectorAll('script[src*="googletagmanager.com/gtag/js"]');
    expect(scripts).toHaveLength(1);
    expect(scripts[0].getAttribute("src")).toContain("G-5LKVKFMSJR");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const configCalls = calls().filter((call) => call[0] === "config");
    expect(configCalls).toHaveLength(1);
    expect(configCalls[0][1]).toBe("G-5LKVKFMSJR");
    expect(configCalls[0][2]).toMatchObject({ send_page_view: true, cookie_expires: 34128000 });
  });

  it("révoque les mesures futures lorsque le consentement est retiré", async () => {
    consent("granted");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(trace("loc=FR\n")));
    const { initAnalytics, setAnalyticsConsent, trackEvent } = await loadAnalytics();
    await initAnalytics();
    setAnalyticsConsent("denied");
    const count = calls().length;
    trackEvent("search", { search_term: "flyers" });
    expect(calls()).toHaveLength(count);
    expect((window as unknown as Record<string, unknown>)["ga-disable-G-5LKVKFMSJR"]).toBe(true);
  });
});

describe("GA4 — première page de la visite", () => {
  it("conserve les vues produit, liste et page locale pendant la validation France", async () => {
    consent("granted");
    let resolveTrace!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise<Response>((resolve) => { resolveTrace = resolve; })));
    const analytics = await loadAnalytics();
    const initialization = analytics.initAnalytics();

    analytics.trackViewItem({ item_id: "businesscards", item_name: "Cartes de visite" });
    analytics.trackSeoContentPage({
      path: "/categorie/impression-papier/cartes-visite-enveloppes",
      name: "Cartes de visite",
      cards: [{ label: "Cartes de visite", path: "/products/businesscards" }],
    });
    analytics.trackSeoContentPage({ path: "/ville/paris/flyers", name: "Impression de flyers à Paris" });
    expect(calls().filter((call) => call[0] === "event")).toHaveLength(0);

    resolveTrace(trace("loc=FR\n"));
    await initialization;
    const events = calls().filter((call) => call[0] === "event").map((call) => call[1]);
    expect(events).toEqual(["view_item", "view_item_list", "view_local_page"]);
  });

  it("abandonne les vues en attente si le visiteur n’est pas en France", async () => {
    consent("granted");
    let resolveTrace!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise<Response>((resolve) => { resolveTrace = resolve; })));
    const analytics = await loadAnalytics();
    const initialization = analytics.initAnalytics();
    analytics.trackViewItem({ item_id: "businesscards", item_name: "Cartes de visite" });

    resolveTrace(trace("loc=BE\n"));
    await initialization;
    expect(calls().filter((call) => call[0] === "event")).toHaveLength(0);
    expect(document.querySelector('script[src*="googletagmanager.com/gtag/js"]')).toBeNull();
  });
});

describe("GA4 — rapports de contenu et conversions", () => {
  async function ready() {
    consent("granted");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(trace("loc=FR\n")));
    const analytics = await loadAnalytics();
    await analytics.initAnalytics();
    return analytics;
  }

  it("mesure une recherche avec son terme et son nombre réel de résultats", async () => {
    const { trackSiteSearch } = await ready();
    trackSiteSearch("  flyers A5  ", 12, "header");
    const event = calls().find((call) => call[0] === "event" && call[1] === "search");
    expect(event?.[2]).toMatchObject({ search_term: "flyers A5", results_count: 12, search_location: "header" });
  });

  it("mesure le produit et sa référence avec l’événement natif view_item", async () => {
    const { trackViewItem } = await ready();
    trackViewItem({ item_id: "businesscards", item_name: "Cartes de visite", item_category: "Impression papier" });
    const event = calls().find((call) => call[0] === "event" && call[1] === "view_item");
    expect(event?.[2]).toMatchObject({
      items: [{ item_id: "businesscards", item_name: "Cartes de visite", item_category: "Impression papier" }],
    });
  });

  it("mesure une sous-catégorie et ses produits avec view_item_list", async () => {
    const { trackSeoContentPage } = await ready();
    trackSeoContentPage({
      path: "/categorie/impression-papier/cartes-visite-enveloppes",
      name: "Cartes de visite",
      cards: [{ label: "Cartes de visite", path: "/products/businesscards" }],
    });
    const event = calls().find((call) => call[0] === "event" && call[1] === "view_item_list");
    expect(event?.[2]).toMatchObject({
      item_list_id: "cartes-visite-enveloppes",
      item_list_name: "Cartes de visite",
      items: [{ item_id: "businesscards", item_name: "Cartes de visite" }],
    });
  });

  it("distingue ville, département, région et offre locale", async () => {
    const { trackSeoContentPage } = await ready();
    trackSeoContentPage({ path: "/ville/paris/flyers", name: "Impression de flyers à Paris" });
    const event = calls().find((call) => call[0] === "event" && call[1] === "view_local_page");
    expect(event?.[2]).toMatchObject({
      seo_target_area_type: "ville",
      seo_target_area_slug: "paris",
      seo_target_offer_slug: "flyers",
      content_group: "local_ville",
    });
  });

  it("mesure une conversion devis sans créer de valeur monétaire fictive", async () => {
    const { trackGenerateLead } = await ready();
    trackGenerateLead("devis_accueil", { lead_product: "500 flyers A5" });
    const event = calls().find((call) => call[0] === "event" && call[1] === "generate_lead");
    expect(event?.[2]).toMatchObject({ form_name: "devis_accueil", lead_product: "500 flyers A5" });
    expect(event?.[2]).not.toHaveProperty("value");
  });
});
