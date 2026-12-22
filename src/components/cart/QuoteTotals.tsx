import { quoteTotals, SHIPPING_ON_QUOTE } from "@/lib/shipping";
const money = (n: number) => `${n.toFixed(2).replace(".", ",")} €`;
export function QuoteTotals({ productsHt, shippingHt, fullyPriced, country, postalCode, loading }: { productsHt: number; shippingHt: number | null; fullyPriced: boolean; country: string; postalCode?: string; loading?: boolean }) {
  const totals = quoteTotals(productsHt, shippingHt, /^(97|98)/.test(postalCode || "") ? "overseas" : country);
  const withShipping = shippingHt != null;
  const totalHt = withShipping ? totals.estimatedTotalHt : totals.productsTotalHt;
  const vat = withShipping ? totals.vatAmount : totals.productsVat;
  const ttc = withShipping ? totals.estimatedTotalTtc : totals.productsTtc;
  const pending = loading ? "Calcul…" : "—";
  return <div className="space-y-3 text-sm">
    <div className="flex justify-between gap-3"><span className="text-muted-foreground">Sous-total produits HT</span><span>{fullyPriced ? money(productsHt) : pending}</span></div>
    <div className="flex justify-between gap-3"><span className="text-muted-foreground">Livraison HT</span><span className="text-right" data-testid="shipping-ht">{loading ? "Calcul…" : shippingHt == null ? SHIPPING_ON_QUOTE : money(shippingHt)}</span></div>
    <div className="flex justify-between gap-3 border-t border-border pt-3 font-semibold"><span>Total HT</span><span data-testid="total-ht">{fullyPriced && totalHt != null && !loading ? money(totalHt) : pending}</span></div>
    <div className="flex justify-between gap-3"><span className="text-muted-foreground">TVA{totals.vatRate != null ? " (20 %)" : ""}</span><span>{fullyPriced && vat != null && !loading ? money(vat) : loading ? pending : "Selon le pays de livraison"}</span></div>
    <div className="flex justify-between gap-3 text-lg font-bold"><span>Total TTC</span><span data-testid="total-ttc">{fullyPriced && ttc != null && !loading ? money(ttc) : pending}</span></div>
  </div>;
}
