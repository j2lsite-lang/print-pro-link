// Google Analytics 4 — consentement préalable, visiteurs situés en France uniquement.
const MEASUREMENT_ID =
  (import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_ANALYTICS_API_KEY as string | undefined) ||
  "G-5LKVKFMSJR";

const CONSENT_KEY = "j2l_analytics_consent_v1";
const CONSENT_MAX_AGE_MS = 183 * 24 * 60 * 60 * 1000;
const GEO_TIMEOUT_MS = 5000;

export const ANALYTICS_OPEN_EVENT = "j2l:open-analytics-preferences";
export const ANALYTICS_CONSENT_EVENT = "j2l:analytics-consent";

export type AnalyticsConsent = "granted" | "denied" | null;

export interface AnalyticsItem {
  item_id: string;
  item_name: string;
  item_category?: string;
  item_category2?: string;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __gaInitialized?: boolean;
    __gaLoading?: boolean;
    __gaFranceApproved?: boolean;
    __gaContactClicks?: boolean;
  }
}

export const gaMeasurementId = MEASUREMENT_ID;
let volatileConsent: AnalyticsConsent = null;
const pendingEvents: Array<{ name: string; params: Record<string, unknown> }> = [];
const MAX_PENDING_EVENTS = 50;

// GA requires the raw `arguments` object to be pushed, not a plain array.
export const gtag = function () {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer.push(arguments);
} as (...args: unknown[]) => void;

export function getAnalyticsConsent(): AnalyticsConsent {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    if (!raw) return volatileConsent;
    const saved = JSON.parse(raw) as { choice?: string; recordedAt?: number };
    if ((saved.choice !== "granted" && saved.choice !== "denied") || !saved.recordedAt) return null;
    if (Date.now() - saved.recordedAt > CONSENT_MAX_AGE_MS) {
      window.localStorage.removeItem(CONSENT_KEY);
      return null;
    }
    return saved.choice;
  } catch {
    return volatileConsent;
  }
}

function disableMeasurement() {
  if (typeof window === "undefined") return;
  pendingEvents.length = 0;
  (window as unknown as Record<string, unknown>)[`ga-disable-${MEASUREMENT_ID}`] = true;
  window.__gaFranceApproved = false;
  if (window.__gaInitialized) {
    gtag("consent", "update", {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
  }
  const cookies = document.cookie ? document.cookie.split(";") : [];
  for (const entry of cookies) {
    const name = entry.split("=")[0]?.trim();
    if (!name || (name !== "_ga" && !name.startsWith("_ga_"))) continue;
    document.cookie = `${name}=; path=/; max-age=0; samesite=lax`;
    document.cookie = `${name}=; path=/; domain=${window.location.hostname}; max-age=0; samesite=lax`;
    document.cookie = `${name}=; path=/; domain=.${window.location.hostname}; max-age=0; samesite=lax`;
  }
}

export function setAnalyticsConsent(choice: Exclude<AnalyticsConsent, null>) {
  volatileConsent = choice;
  try {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice, recordedAt: Date.now() }));
  } catch {
    // Le choix reste valable pour la page courante si le stockage est bloqué.
  }
  window.dispatchEvent(new CustomEvent(ANALYTICS_CONSENT_EVENT, { detail: choice }));
  if (choice === "denied") disableMeasurement();
  else void initAnalytics();
}

/** Le pays est fourni par Cloudflare, sans service externe ni conservation de l'adresse IP. */
export async function isFrenchVisitor(fetchImpl: typeof fetch = fetch): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), GEO_TIMEOUT_MS);
  try {
    const response = await fetchImpl("/cdn-cgi/trace", {
      cache: "no-store",
      credentials: "omit",
      signal: controller.signal,
    });
    if (!response.ok) return false;
    const trace = await response.text();
    return /^loc=FR$/m.test(trace);
  } catch {
    // En cas de pays indéterminable, aucune mesure n'est déclenchée.
    return false;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function initAnalytics() {
  if (typeof window === "undefined" || !MEASUREMENT_ID) return;
  if (getAnalyticsConsent() !== "granted" || window.__gaInitialized || window.__gaLoading) return;

  window.__gaLoading = true;
  const approved = await isFrenchVisitor();
  window.__gaLoading = false;
  if (!approved || getAnalyticsConsent() !== "granted") {
    pendingEvents.length = 0;
    return;
  }

  window.__gaFranceApproved = true;
  window.__gaInitialized = true;
  (window as unknown as Record<string, unknown>)[`ga-disable-${MEASUREMENT_ID}`] = false;
  window.dataLayer = window.dataLayer || [];
  window.gtag = gtag;

  gtag("consent", "default", {
    analytics_storage: "granted",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    functionality_storage: "granted",
    security_storage: "granted",
  });
  gtag("js", new Date());

  if (!document.querySelector(`script[src*="googletagmanager.com/gtag/js"]`)) {
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
    script.dataset.j2lAnalytics = "true";
    document.head.appendChild(script);
  }

  // GA4 envoie la page initiale ici puis les navigations SPA via la mesure
  // améliorée « Changements de page basés sur l'historique du navigateur ».
  gtag("config", MEASUREMENT_ID, {
    send_page_view: true,
    page_location: window.location.href,
    page_title: document.title,
    page_referrer: document.referrer || undefined,
    cookie_expires: 34128000,
    cookie_update: true,
  });

  // Les vues de la page d'arrivée ont pu être demandées pendant le contrôle
  // Cloudflare : elles ne partent qu'après consentement et validation France.
  const queuedEvents = pendingEvents.splice(0);
  for (const event of queuedEvents) {
    gtag("event", event.name, { ...event.params, send_to: MEASUREMENT_ID });
  }
}

function canTrack() {
  return typeof window !== "undefined" && !!MEASUREMENT_ID &&
    window.__gaInitialized === true && window.__gaFranceApproved === true &&
    getAnalyticsConsent() === "granted";
}

function cleanParams(params: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(params)
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([key, value]) => [key, typeof value === "string" ? value.slice(0, 500) : value]),
  );
}

export function trackPageView(path: string) {
  if (!canTrack()) return;
  gtag("event", "page_view", {
    page_path: path,
    page_location: window.location.href,
    page_title: document.title,
    send_to: MEASUREMENT_ID,
  });
}

/** Envoi d'un événement GA4 uniquement après consentement et validation France. */
export function trackEvent(name: string, params: Record<string, unknown> = {}) {
  if (canTrack()) {
    gtag("event", name, { ...cleanParams(params), send_to: MEASUREMENT_ID });
    return;
  }
  if (typeof window === "undefined" || !MEASUREMENT_ID ||
      window.__gaLoading !== true || getAnalyticsConsent() !== "granted") return;
  if (pendingEvents.length >= MAX_PENDING_EVENTS) pendingEvents.shift();
  pendingEvents.push({ name, params: cleanParams(params) });
}

export function trackSiteSearch(searchTerm: string, resultsCount: number, searchLocation: string) {
  const term = searchTerm.trim();
  if (!term) return;
  trackEvent("search", {
    search_term: term.slice(0, 200),
    results_count: Math.max(0, Math.floor(resultsCount)),
    search_location: searchLocation,
  });
}

export function trackViewItem(item: AnalyticsItem) {
  if (!item.item_id || !item.item_name) return;
  trackEvent("view_item", {
    currency: "EUR",
    items: [cleanParams(item as unknown as Record<string, unknown>)],
  });
}

export function trackViewItemList(listId: string, listName: string, items: AnalyticsItem[]) {
  if (!listId || !listName) return;
  trackEvent("view_item_list", {
    item_list_id: listId,
    item_list_name: listName,
    items: items.slice(0, 25).map((item) => cleanParams(item as unknown as Record<string, unknown>)),
  });
}

/** Catégories SEO et pages locales : événements complétant les rapports Pages natifs. */
export function trackSeoContentPage(input: {
  path: string;
  name: string;
  cards?: Array<{ label: string; path: string }>;
}) {
  const category = input.path.match(/^\/categorie\/([^/]+)(?:\/([^/]+))?$/);
  if (category) {
    const items = (input.cards || []).flatMap((card) => {
      const match = card.path.match(/^\/products\/([^/]+)$/);
      return match ? [{ item_id: match[1], item_name: card.label, item_category: input.name }] : [];
    });
    trackViewItemList(category[2] || category[1], input.name, items);
    return;
  }

  const local = input.path.match(/^\/(ville|departement|region)\/([^/]+)(?:\/([^/]+))?$/);
  if (local) {
    trackEvent("view_local_page", {
      content_group: `local_${local[1]}`,
      // Zone ciblée par la page SEO — jamais la localisation réelle du visiteur
      // (celle-ci provient uniquement des dimensions natives GA4 Ville/Pays).
      seo_target_area_type: local[1],
      seo_target_area_slug: local[2],
      seo_target_page_name: input.name,
      seo_target_offer_slug: local[3],
    });
  }
}

/** Conversion envoyée uniquement après confirmation réelle du serveur. */
export function trackGenerateLead(formName: string, params: Record<string, unknown> = {}) {
  trackEvent("generate_lead", { form_name: formName, ...params });
}

/** Clics de contact sans transmettre de numéro ni d'adresse e-mail à GA4. */
export function initContactClickTracking() {
  if (typeof window === "undefined" || !MEASUREMENT_ID) return;
  if (window.__gaContactClicks) return;
  window.__gaContactClicks = true;

  document.addEventListener(
    "click",
    (event) => {
      const target = event.target as HTMLElement | null;
      const link = target?.closest?.("a[href^='tel:'], a[href^='mailto:']") as HTMLAnchorElement | null;
      if (!link) return;
      const href = link.getAttribute("href") || "";
      if (href.startsWith("tel:")) trackEvent("phone_click", { contact_method: "phone" });
      if (href.startsWith("mailto:")) trackEvent("email_click", { contact_method: "email" });
    },
    { capture: true },
  );
}
