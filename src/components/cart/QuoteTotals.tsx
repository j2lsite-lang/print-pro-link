import { quoteTotals } from "@/lib/shipping";

const money = (n: number) => `${n.toFixed(2).replace(".", ",")} €`;

/** Estimated totals of the quote basket: products only, delivery is settled by J2L Print afterwards. */
export function QuoteTotals({ productsHt, fullyPriced }: { productsHt: number; fullyPriced: boolean }) {
  const totals = quoteTotals(productsHt, null, "FR");
  const show = (n: number | null) => (fullyPriced && n != null ? money(n) : "—");
  return (
    <div className="space-y-3 text-sm">
      <div className="flex justify-between gap-3 font-semibold"><span>Total estimatif HT</span><span data-testid="total-ht">{show(totals.productsTotalHt)}</span></div>
      <div className="flex justify-between gap-3"><span className="text-muted-foreground">TVA (20 %)</span><span data-testid="total-vat">{show(totals.productsVat)}</span></div>
      <div className="flex justify-between gap-3 text-lg font-bold"><span>Total estimatif TTC</span><span data-testid="total-ttc">{show(totals.productsTtc)}</span></div>
      <p className="text-xs text-muted-foreground">Frais de livraison précisés par J2L Print lors de la finalisation de votre devis.</p>
    </div>
  );
}
