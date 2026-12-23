import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Trash2, ShoppingBag, Pencil, Loader2, FileText, CheckCircle } from "lucide-react";
import { toast } from "sonner";
import { cartEditPath } from "@/lib/cart-edit";
import { readableOptions, copiesLabel } from "@/lib/option-labels";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCart } from "@/hooks/useCart";
import { QuoteTotals } from "@/components/cart/QuoteTotals";
import { supabase } from "@/integrations/supabase/client";
import { getSupplierPrice, hasSupplierPrice } from "@/lib/pricing";
import { getProduct, getPrice, batchPrices } from "@/lib/printcom";
import { supplierQuantities, supplierSelection } from "@/lib/supplier-quantities";
import { productUrlFor } from "@/lib/quote-origin";
import { trackGenerateLead } from "@/lib/analytics";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Cart() {
  const { items, removeItem, total, clearCart } = useCart();
  const fullyPriced = items.every((item) => item.unitPrice != null && item.unitPrice > 0);
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState<{ reference: string; email: string } | null>(null);
  // Verrou d'envoi : un double-clic ne crée jamais deux demandes ni deux e-mails.
  const submittingRef = useRef(false);

  const sendQuote = async (event: React.FormEvent) => {
    event.preventDefault();
    const customerEmail = email.trim();
    if (!EMAIL.test(customerEmail)) {
      toast.error("Indiquez une adresse e-mail valide pour recevoir votre devis.");
      return;
    }
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      // Revalidate exact stored configurations against live supplier data. Fail closed.
      for (const item of items) {
        if (!item.configuration || !Number.isSafeInteger(item.copies) || item.copies <= 0
          || Number(item.configuration.copies) !== item.copies) {
          throw new Error(`Reconfigurez « ${item.productName} » avant d'envoyer votre demande.`);
        }
        const product = await getProduct(item.sku);
        const props = product.properties || product.configurableProperties || [];
        const allowed = supplierQuantities(props.find((p: { slug: string }) => p.slug === "copies"), supplierSelection(product, item.configuration), product.excludes);
        if (!allowed.includes(item.copies)) throw new Error(`Quantité indisponible pour « ${item.productName} ». Reconfigurez ce produit.`);
      }
      // One grouped Print.com price call when several configurations are concerned.
      const prices = items.length > 1
        ? (await batchPrices(items.map((i) => ({ sku: i.sku, options: i.configuration })))).results
        : [await getPrice(items[0].sku, items[0].configuration)];
      items.forEach((item, idx) => {
        const price = prices[idx];
        if (!price || price?.error || price?.errorMessage || !hasSupplierPrice(price)) {
          throw new Error(`Configuration indisponible pour « ${item.productName} ». Aucune demande envoyée.`);
        }
        if (Math.abs(getSupplierPrice(price) - (item.supplierPriceHT ?? 0)) > 0.00001) {
          throw new Error(`Le tarif de « ${item.productName} » a changé. Reconfigurez ce produit avant d'envoyer votre demande.`);
        }
      });

      // Server re-prices every line from live Print.com data and records the quote.
      const reference = `DEVIS-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const { data: saved, error } = await supabase.functions.invoke("submit-quote", {
        body: {
          reference,
          email: customerEmail,
          items: items.map((i) => ({
            productName: i.productName,
            sku: i.sku,
            productUrl: productUrlFor(i.sku, i.productUrl),
            quantity: i.quantity,
            copies: i.copies,
            configuration: i.configuration,
            options: i.options,
            includeDesignFee: !!i.includeDesignFee,
            fileUrl: i.fileUrl || null,
            fileName: i.originalFileName || null,
          })),
        },
      });
      if (error) {
        let detail = "";
        try { detail = (await (error as any).context?.json())?.error ?? ""; } catch { /* ignore */ }
        throw new Error(detail || "Demande de devis refusée : configuration à vérifier.");
      }
      if (!saved?.reference) throw new Error("Demande de devis non enregistrée.");

      // E-mails (J2L Print + confirmation client) : envoyés uniquement après l'enregistrement,
      // et rédigés à partir des lignes enregistrées par le serveur.
      try {
        const { error: mailError } = await supabase.functions.invoke("send-quote-smtp", {
          body: {
            type: "devis",
            reference,
            email: customerEmail,
            pageUrl: productUrlFor(items[0]?.sku, items[0]?.productUrl) || window.location.href,
          },
        });
        if (mailError) console.error("Notification devis non envoyée:", mailError);
      } catch (mailErr) {
        console.error("Notification devis non envoyée:", mailErr);
      }

      trackGenerateLead("devis_panier", {
        quote_reference: saved.reference,
        value: saved.estimatedTotalHt ?? undefined,
        currency: "EUR",
        item_count: items.length,
      });
      setSent({ reference: saved.reference, email: customerEmail });
      clearCart();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (sent) {
    return (
      <div className="container flex flex-col items-center justify-center py-20 text-center" role="status">
        <CheckCircle className="h-16 w-16 text-primary" />
        <h1 className="mt-4 font-display text-2xl font-bold text-foreground">Votre demande de devis est envoyée</h1>
        <p className="mt-3 max-w-md text-muted-foreground">
          Référence <span className="font-semibold text-foreground">{sent.reference}</span>. Une confirmation part à{" "}
          <span className="font-semibold text-foreground">{sent.email}</span>. J2L Print vous recontacte pour finaliser
          votre devis et les frais de livraison.
        </p>
        <Button asChild className="mt-6">
          <Link to="/products">Retour au catalogue</Link>
        </Button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="container flex flex-col items-center justify-center py-20">
        <ShoppingBag className="h-16 w-16 text-muted-foreground/30" />
        <h2 className="mt-4 font-display text-2xl font-bold text-foreground">Votre panier de devis est vide</h2>
        <p className="mt-2 text-muted-foreground">Ajoutez des produits depuis notre catalogue.</p>
        <Button asChild className="mt-6">
          <Link to="/products">Voir le catalogue</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="container py-10 pr-[4.75rem] min-[1500px]:pr-8">
      <h1 className="font-display text-3xl font-bold text-foreground">Panier de devis</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        {/* Items */}
        <div className="space-y-4 lg:col-span-2">
          {items.map((item) => {
            const price = item.unitPrice ? item.unitPrice * item.quantity : null;
            // Filter out internal/technical options
            const displayOptions = readableOptions(item.options);

            return (
              <div key={item.id} className="rounded-xl border border-border bg-card p-5 shadow-card">
                <div className="flex items-start gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                    <ShoppingBag className="h-6 w-6 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-display font-semibold text-card-foreground">{item.productName}</h3>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Réf : {item.sku} · <span className="font-semibold text-foreground">{copiesLabel(item.copies)}</span>
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        {price != null ? (
                          <p className="font-display font-bold text-foreground text-lg">
                             {price.toFixed(2).replace(".", ",")} € <span className="text-xs font-normal text-muted-foreground">HT</span>
                          </p>
                        ) : (
                          <p className="text-sm text-muted-foreground italic">Sur devis</p>
                        )}
                      </div>
                    </div>

                    {displayOptions.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {displayOptions.map(([k, label]) => (
                          <span
                            key={k}
                            className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"
                          >
                            <span className="font-medium text-foreground">{k} :</span> {label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-end gap-5 border-t border-border pt-3">
                  {cartEditPath(item) && (
                    <Link
                      to={cartEditPath(item)!}
                      state={{ replaceCartItem: item.id }}
                      className="flex items-center gap-1 text-xs text-foreground hover:text-primary transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Modifier
                    </Link>
                  )}
                  <button
                    onClick={() => removeItem(item.id)}
                    className="flex items-center gap-1 text-xs text-destructive hover:text-destructive/80 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Supprimer
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Summary */}
        <div className="rounded-xl border border-border bg-card p-6 shadow-card h-fit sticky top-24">
          <h3 className="font-display text-lg font-semibold text-card-foreground">Résumé</h3>
          <div className="mt-4">
            <QuoteTotals productsHt={total} fullyPriced={fullyPriced} />
          </div>
          <form onSubmit={sendQuote} className="mt-5 space-y-3 border-t border-border pt-4" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="quote-email">Votre adresse e-mail</Label>
              <Input
                id="quote-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="vous@exemple.fr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />}
              Envoyer ma demande de devis
            </Button>
            <p className="text-xs text-muted-foreground">
              Sans engagement et sans paiement en ligne. Nous vous recontactons pour finaliser votre devis.
            </p>
          </form>
          <Button asChild variant="outline" size="sm" className="mt-2 w-full">
            <Link to="/products">Continuer mes achats</Link>
          </Button>
          <Button variant="ghost" size="sm" className="mt-2 w-full text-destructive" onClick={clearCart}>
            Vider le panier
          </Button>
        </div>
      </div>
    </div>
  );
}
