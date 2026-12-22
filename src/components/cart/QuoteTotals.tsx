import { quoteTotals, SHIPPING_ON_QUOTE } from "@/lib/shipping";
const money = (n: number) => `${n.toFixed(2).replace(".", ",")} €`;
export function QuoteTotals({ productsHt, shippingHt, fullyPriced, country, postalCode }: { productsHt: number; shippingHt: number | null; fullyPriced: boolean; country: string; postalCode?: string }) {
  const totals = quoteTotals(productsHt, shippingHt, /^(97|98)/.test(postalCode || "") ? "overseas" : country);
  // Delivery not available yet: the totals of the products are still shown, clearly marked "hors livraison".
  const withShipping = shippingHt != null;
  const suffix = withShipping ? "" : " (hors livraison)";
  const totalHt = withShipping ? totals.estimatedTotalHt : totals.productsTotalHt;
  const vat = withShipping ? totals.vatAmount : totals.productsVat;
  const ttc = withShipping ? totals.estimatedTotalTtc : totals.productsTtc;
  return <div className="space-y-3 text-sm">
    <div className="flex justify-between gap-3"><span className="text-muted-foreground">Sous-total produits HT</span><span>{fullyPriced ? money(productsHt) : "Sur devis"}</span></div>
    <div className="flex justify-between gap-3"><span className="text-muted-foreground">Livraison HT</span><span className="text-right">{shippingHt == null ? SHIPPING_ON_QUOTE : money(shippingHt)}</span></div>
    <div className="flex justify-between gap-3 border-t border-border pt-3 font-semibold"><span>Total estimatif HT{suffix}</span><span>{fullyPriced && totalHt != null ? money(totalHt) : "À confirmer sur devis"}</span></div>
    <div className="flex justify-between gap-3"><span className="text-muted-foreground">TVA{totals.vatRate != null ? " (20 %)" : ""}</span><span>{fullyPriced && vat != null ? money(vat) : "À confirmer sur devis"}</span></div>
    <div className="flex justify-between gap-3 text-lg font-bold"><span>Total estimatif TTC{suffix}</span><span>{fullyPriced && ttc != null ? money(ttc) : "Sur devis"}</span></div>
  </div>;
}
