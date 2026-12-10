// Exact configuration key shared by the price recorder and the Merchant feed.
export function priceConfigKey(options: Record<string, unknown>, copies: number, deliveryPromise: number): string {
  const o: Record<string, string> = {};
  for (const k of Object.keys(options).sort()) if (k !== "copies" && k !== "urgency" && options[k] != null) o[k] = String(options[k]);
  return JSON.stringify({ o, c: Number(copies), d: Number(deliveryPromise) });
}
