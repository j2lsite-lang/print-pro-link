import { Loader2, ShoppingCart, RefreshCw, Palette, Truck, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { copiesLabel, frenchValue } from "@/lib/option-labels";
import { getResalePrice, DESIGN_FEE_BASE, PRICING_NOTICE } from "@/lib/pricing";

interface OptionItem {
  slug: string | number | null;
  name?: string;
  nullable?: boolean;
}

interface ConfigurableProp {
  slug: string;
  title: string;
  options: OptionItem[];
}

interface PriceSummaryProps {
  priceResult: any;
  priceLoading: boolean;
  priceError?: string | null;
  onAddToCart: () => void;
  onCallback?: () => void;
  onRetryPrice?: () => void;
  disabled: boolean;
  selectedOptions: Record<string, string>;
  configurableProps: ConfigurableProp[];
  includeDesignFee: boolean;
  onToggleDesignFee: (checked: boolean) => void;
  shippingOptions?: any[];
  shippingLoading?: boolean;
  copies?: string;
}

const vatOf = (ht: number) => Math.round((ht * 0.2 + Number.EPSILON) * 100) / 100;

function getOptionLabel(prop: ConfigurableProp, selectedSlug: string): string {
  // Yes/no choices read "Oui"/"Non" whatever verb the supplier uses ("Rainer", "Optimiser"…).
  if (selectedSlug === "yes" || selectedSlug === "no") return frenchValue(selectedSlug);
  const match = prop.options.find((o) => String(o.slug) === selectedSlug);
  if (match?.name) return match.name;
  return frenchValue(selectedSlug);
}

export default function PriceSummary({
  priceResult,
  priceLoading,
  priceError,
  onAddToCart,
  onCallback,
  onRetryPrice,
  disabled,
  selectedOptions,
  configurableProps,
  includeDesignFee,
  onToggleDesignFee,
  shippingOptions = [],
  shippingLoading,
  copies,
}: PriceSummaryProps) {
  const summaryItems = configurableProps.filter((p) => selectedOptions[p.slug]);

  const designFee = includeDesignFee ? DESIGN_FEE_BASE : 0;

  return (
    <div className="rounded-xl border border-border bg-card/90 backdrop-blur-sm p-5 lg:p-6 space-y-5">
      <h3 className="font-display text-lg font-bold text-foreground">Récapitulatif</h3>
      {copiesLabel(copies) && <p className="text-sm text-muted-foreground">Quantité : {copiesLabel(copies)}</p>}

      {/* Options list — one line per option, label left, full value right */}
      {summaryItems.length > 0 && (
        <div className="space-y-0">
          {summaryItems.map((prop) => (
            <div
              key={prop.slug}
              className="grid grid-cols-[1fr_auto] gap-3 py-2.5 border-b border-border/50 last:border-b-0"
            >
              <span className="text-sm text-muted-foreground">{prop.title}</span>
              <span className="text-sm text-foreground font-medium text-right break-words max-w-[200px]">
                {getOptionLabel(prop, selectedOptions[prop.slug])}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Design fee toggle */}
      <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/40 p-3">
        <Checkbox
          id="design-fee"
          checked={includeDesignFee}
          onCheckedChange={(checked) => onToggleDesignFee(checked === true)}
          className="mt-0.5"
        />
        <label htmlFor="design-fee" className="cursor-pointer space-y-0.5">
          <span className="flex items-center gap-1 text-sm font-medium text-foreground">
            <Palette className="h-3.5 w-3.5 text-primary" />
            Conception de maquette
          </span>
          <span className="text-xs text-muted-foreground block">
            À partir de {DESIGN_FEE_BASE} € HT (si vous ne fournissez pas de fichier)
          </span>
        </label>
      </div>

      {/* Price block */}
      <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
        {priceLoading ? (
          <div className="flex items-center justify-center gap-2 py-3 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm">Calcul du prix…</span>
          </div>
        ) : priceError ? (
          <div className="space-y-2 py-2">
            <p className="text-sm text-destructive">{priceError}</p>
            {onRetryPrice && (
              <Button variant="outline" size="sm" onClick={onRetryPrice} className="w-full">
                <RefreshCw className="mr-2 h-3 w-3" />
                Réessayer
              </Button>
            )}
          </div>
        ) : priceResult ? (
          <div className="space-y-3">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Impression HT · lot configuré</span>
                <span className="text-foreground font-medium">{getResalePrice(priceResult).toFixed(2).replace(".", ",")} €</span>
              </div>
              {priceResult?.deliveryDays && (
                <p className="text-xs text-muted-foreground">
                  Délai : {priceResult.deliveryDays} jours ouvrés
                </p>
              )}
              {includeDesignFee && (
                <div className="flex justify-between">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Palette className="h-3 w-3" /> Maquette
                  </span>
                  <span className="text-foreground font-medium">{DESIGN_FEE_BASE.toFixed(2)} €</span>
                </div>
              )}
            </div>

            {/* Totals: same figures as the quote basket for this configuration delivered in France */}
            {(() => {
              const productsHt = getResalePrice(priceResult) + designFee;
              const shippingHt = shippingOptions.length ? shippingOptions[0].cost : null;
              const totalHt = productsHt + (shippingHt ?? 0);
              const eur = (n: number) => `${n.toFixed(2).replace(".", ",")} €`;
              return (
                <div className="border-t border-border pt-3 space-y-1">
                  <p className="text-xs text-muted-foreground">Prix HT pour cette configuration</p>
                  <p className="text-3xl lg:text-4xl font-bold text-foreground font-display">{eur(productsHt)}</p>
                  <div className="space-y-1 pt-1 text-sm">
                    <div className="flex justify-between"><span className="text-muted-foreground flex items-center gap-1"><Truck className="h-3 w-3 shrink-0" /> Livraison HT (France)</span><span className="text-foreground" data-testid="price-shipping">{shippingLoading ? "Calcul…" : shippingHt != null ? eur(shippingHt) : "Calculée dans le panier"}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Total HT</span><span className="text-foreground" data-testid="price-total-ht">{shippingLoading ? "Calcul…" : eur(totalHt)}</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">TVA (20 %)</span><span className="text-foreground">{shippingLoading ? "Calcul…" : eur(vatOf(totalHt))}</span></div>
                    <div className="flex justify-between font-semibold"><span>Total TTC</span><span data-testid="price-ttc">{shippingLoading ? "Calcul…" : eur(totalHt + vatOf(totalHt))}</span></div>
                  </div>
                  <p className="text-xs text-muted-foreground">Livraison calculée automatiquement selon les produits et le code postal, sans majoration.</p>
                </div>
              );
            })()}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground py-2">
            Tarif sur devis
          </p>
        )}
      </div>

      <p className="text-xs text-muted-foreground">{PRICING_NOTICE} Livraison calculée automatiquement dans le panier selon les produits et le code postal, sans majoration.</p>

      <Button
        onClick={onAddToCart}
        disabled={disabled}
        className="w-full"
        size="lg"
      >
        <ShoppingCart className="mr-2 h-4 w-4" />
        Ajouter au devis
      </Button>
      {onCallback && (
        <Button type="button" variant="outline" className="w-full" size="lg" onClick={onCallback}>
          <Phone className="mr-2 h-4 w-4" />
          Être rappelé
        </Button>
      )}
    </div>
  );
}
