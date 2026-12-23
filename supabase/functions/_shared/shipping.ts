// Transport amounts are raw supplier HT, never product resale prices.
export type ShippingChoice = { method: string; carrier: string; cost: number; deliveryDate?: string };
export type ShippingLine = { sku: string; quantity: number; copies: number; configuration: Record<string, unknown> };
export type ShippingAddress = { country: string; postalCode?: string; city?: string; street?: string; houseNumber?: string };
export type SupplierCall = (method: string, path: string, body?: unknown) => Promise<{ ok: boolean; data: any }>;
// Shown only when the supplier returns no transport amount at all (e.g. overseas destinations).
export const SHIPPING_ON_QUOTE = "Non disponible pour cette destination";
export const roundMoney = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

// Observed 2026-12-23: the supplier only lists every carrier (and its real lowest rates)
// when the address carries `postcode` — its documented field name. Country alone, or the
// unknown `postalCode` key, returned UPS only (27.35 instead of 11.95 on the same item).
// Before the customer types a postcode, mainland France is priced with a reference one.
export const FRANCE_REFERENCE_POSTCODE = "75001";
export function supplierAddress(address: ShippingAddress): { country: string; postcode?: string } {
  const postcode = (address.postalCode || "").trim() || (address.country === "FR" ? FRANCE_REFERENCE_POSTCODE : "");
  return postcode ? { country: address.country, postcode } : { country: address.country };
}

export function shippingChoices(data: any): ShippingChoice[] {
  const choices = new Map<string, ShippingChoice>();
  for (const group of Array.isArray(data?.results) ? data.results : []) {
    for (const p of Array.isArray(group?.possibilities) ? group.possibilities : []) {
      // cost already contains the supplier transport charge, not base + cost.
      const cost = p?.price?.cost;
      if (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0 || !p.method || p.alternativeLocation) continue;
      const choice = { method: String(p.method), carrier: String(p.carrier || ""), cost: roundMoney(cost), deliveryDate: p.deliveryDate };
      const previous = choices.get(choice.method);
      if (!previous || choice.cost < previous.cost) choices.set(choice.method, choice);
    }
  }
  return [...choices.values()].sort((a, b) => a.cost - b.cost);
}

export function quoteTotals(productsHt: number, shippingHt: number | null, country = "FR") {
  const totalHt = shippingHt == null ? null : roundMoney(productsHt + shippingHt);
  // Foreign/overseas taxation is confirmed on the quote, never guessed.
  const vatRate = country === "FR" ? 0.2 : null;
  const vat = totalHt == null || vatRate == null ? null : roundMoney(totalHt * vatRate);
  // Products alone (delivery excluded): always computable, so a known price is never hidden
  // behind "à confirmer" just because the delivery charge is not available yet.
  const productsVat = vatRate == null ? null : roundMoney(productsHt * vatRate);
  return { productsTotalHt: roundMoney(productsHt), shippingHt, estimatedTotalHt: totalHt, vatRate, vatAmount: vat, estimatedTotalTtc: totalHt == null || vat == null ? null : roundMoney(totalHt + vat),
    productsVat, productsTtc: productsVat == null ? null : roundMoney(productsHt + productsVat) };
}

export async function calculateShipping(lines: ShippingLine[], address: ShippingAddress, call: SupplierCall, method?: string) {
  const unavailable = { status: "on_quote" as const, shippingHt: null, choices: [] as ShippingChoice[], selectedMethod: null as string | null };
  if (!address.country || !lines.length) return unavailable;
  if (address.country === "FR" && /^(97|98)/.test(address.postalCode || "")) return unavailable;
  const destination = supplierAddress(address);
  try {
    // The supplier prices and ships each configured item on its own: every line gets
    // its real transport amount (repeated lots counted once each), never a flat rate.
    const perLine: { quantity: number; choices: ShippingChoice[] }[] = [];
    for (const line of lines) {
      const { urgency: _urgency, ...options } = line.configuration;
      const response = await call("POST", "/shipping/shipping-possibilities", {
        address: destination, item: { sku: line.sku, options: { ...options, copies: line.copies } },
      });
      if (!response.ok) return unavailable;
      const choices = shippingChoices(response.data);
      if (!choices.length) return unavailable;
      perLine.push({ quantity: line.quantity, choices });
    }
    // Services every line can use, with their summed real amounts.
    const common = perLine[0].choices.filter(c => perLine.every(l => l.choices.some(o => o.method === c.method))).map(c => ({
      ...c, cost: roundMoney(perLine.reduce((sum, l) => sum + l.choices.find(o => o.method === c.method)!.cost * l.quantity, 0)),
    })).sort((a, b) => a.cost - b.cost);
    const selected = (method ? common.find(c => c.method === method) : undefined) ?? common[0];
    if (selected) return { status: "calculated" as const, shippingHt: selected.cost, choices: common, selectedMethod: selected.method };
    // No shared service: each line travels with its own cheapest one.
    return { status: "calculated" as const, shippingHt: roundMoney(perLine.reduce((sum, l) => sum + l.choices[0].cost * l.quantity, 0)), choices: [] as ShippingChoice[], selectedMethod: null as string | null };
  } catch { return unavailable; }
}
