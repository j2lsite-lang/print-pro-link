import { PRICING_NOTICE, DESIGN_FEE_BASE } from "@/lib/pricing";

export default function PricingNotice() {
  return (
    <div className="space-y-1 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">Prix selon configuration</p>
      <p>{PRICING_NOTICE}</p>
      <p className="text-xs">Montants HT. Livraison calculée automatiquement selon les produits et le code postal, aux tarifs Print.com sans majoration. Conception de maquette en option à partir de {DESIGN_FEE_BASE} € HT. Total HT, TVA et total TTC chiffrés dans le panier.</p>
    </div>
  );
}