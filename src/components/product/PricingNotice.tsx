import { PRICING_NOTICE, DESIGN_FEE_BASE } from "@/lib/pricing";

export default function PricingNotice() {
  return (
    <div className="space-y-1 text-sm text-muted-foreground">
      <p className="font-medium text-foreground">Prix selon configuration</p>
      <p>{PRICING_NOTICE}</p>
      <p className="text-xs">Montants HT. Frais de livraison précisés par J2L Print lors de la finalisation de votre devis, sans majoration. Conception de maquette en option à partir de {DESIGN_FEE_BASE} € HT. Total HT, TVA et total TTC des produits chiffrés dans le panier de devis.</p>
    </div>
  );
}