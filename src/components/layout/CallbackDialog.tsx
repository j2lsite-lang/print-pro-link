import { useEffect, useRef, useState } from "react";
import { CheckCircle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { CALLBACK_EVENT } from "@/lib/callback";
import { readQuoteOrigin, originSummary } from "@/lib/quote-origin";
import { trackGenerateLead } from "@/lib/analytics";

const FIELD = "flex w-full rounded-xl border border-border bg-background/25 px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary/55";

/** Callback request form, available on every page through the "Être rappelé" buttons. */
export default function CallbackDialog() {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [subject, setSubject] = useState("");
  const sendingRef = useRef(false);
  const { toast } = useToast();

  useEffect(() => {
    const handler = (event: Event) => {
      setSubject((event as CustomEvent<{ subject?: string }>).detail?.subject || "");
      setSent(false);
      setOpen(true);
    };
    window.addEventListener(CALLBACK_EVENT, handler);
    return () => window.removeEventListener(CALLBACK_EVENT, handler);
  }, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sendingRef.current) return;
    sendingRef.current = true;
    setLoading(true);
    const data = new FormData(event.currentTarget);
    const name = String(data.get("cb_name") || "").trim();
    const phone = String(data.get("cb_phone") || "").trim();
    const timeSlot = String(data.get("cb_slot") || "") || null;
    const message = String(data.get("cb_message") || "").trim() || null;
    const topic = subject.trim() || null;
    // The product context is attached only when the subject still names that product.
    const stored = readQuoteOrigin();
    const origin = stored && (!topic || topic === stored.productName.trim()) ? stored : null;
    let mailed = false;
    const { supabase } = await import("@/integrations/supabase/client");
    const { error } = await supabase.from("callback_requests").insert({
      name,
      phone,
      time_slot: timeSlot,
      subject: topic || origin?.productName || null,
      message: [message, originSummary(origin)].filter(Boolean).join("\n\n") || null,
    });
    if (!error) {
      try {
        const { error: mailError } = await supabase.functions.invoke("send-quote-smtp", {
          body: {
            type: "callback",
            name,
            firstName: name.split(" ")[0],
            phone,
            timeSlot,
            subject: topic,
            product: topic || origin?.productName,
            message,
            pageUrl: origin?.productUrl || window.location.href,
            productUrl: origin?.productUrl,
            items: origin ? [origin] : undefined,
          },
        });
        mailed = !mailError;
        if (mailError) console.error("Notification rappel non envoyée:", mailError);
      } catch (mailErr) {
        console.error("Notification rappel non envoyée:", mailErr);
      }
    }
    sendingRef.current = false;
    setLoading(false);
    if (error) {
      toast({ title: "Erreur", description: "Impossible d'envoyer la demande. Veuillez réessayer ou appelez-nous au 03 29 30 44 79.", variant: "destructive" });
      return;
    }
    trackGenerateLead("rappel_telephonique");
    setSent(true);
    if (!mailed) console.warn("Demande de rappel enregistrée sans notification e-mail.");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Être rappelé</DialogTitle>
          <DialogDescription>Laissez vos coordonnées, nous vous rappelons rapidement.</DialogDescription>
        </DialogHeader>
        {sent ? (
          <div className="py-8 text-center">
            <CheckCircle className="mx-auto mb-3 h-10 w-10 text-primary" />
            <p className="font-semibold text-foreground">Merci ! Nous vous rappelons bientôt.</p>
            <Button variant="outline" className="mt-5" onClick={() => setOpen(false)}>Fermer</Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="cb_name">Nom</Label>
                <Input id="cb_name" name="cb_name" placeholder="Votre nom" required maxLength={200} />
              </div>
              <div>
                <Label htmlFor="cb_phone">Téléphone</Label>
                <Input id="cb_phone" name="cb_phone" type="tel" placeholder="06 12 34 56 78" required minLength={4} maxLength={50} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="cb_slot">Créneau souhaité</Label>
                <select id="cb_slot" name="cb_slot" className={FIELD}>
                  <option>Matin</option>
                  <option>Après-midi</option>
                  <option>Soir</option>
                </select>
              </div>
              <div>
                <Label htmlFor="cb_subject">Sujet</Label>
                <Input id="cb_subject" name="cb_subject" placeholder="Ex : devis bâche" maxLength={500}
                  value={subject} onChange={(event) => setSubject(event.target.value)} />
              </div>
            </div>
            <div>
              <Label htmlFor="cb_message">Message</Label>
              <textarea id="cb_message" name="cb_message" className={FIELD} placeholder="Détails..." rows={3} maxLength={5000} />
            </div>
            <div className="flex gap-3">
              <Button type="submit" disabled={loading} className="font-bold">
                {loading ? "Envoi…" : "Envoyer ma demande de rappel"}
              </Button>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
