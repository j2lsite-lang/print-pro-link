import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  ANALYTICS_OPEN_EVENT,
  getAnalyticsConsent,
  setAnalyticsConsent,
} from "@/lib/analytics";

export default function CookieConsent() {
  const [visible, setVisible] = useState(() => getAnalyticsConsent() === null);

  useEffect(() => {
    const open = () => setVisible(true);
    window.addEventListener(ANALYTICS_OPEN_EVENT, open);
    return () => window.removeEventListener(ANALYTICS_OPEN_EVENT, open);
  }, []);

  if (!visible) return null;

  const choose = (choice: "granted" | "denied") => {
    setAnalyticsConsent(choice);
    setVisible(false);
  };

  return (
    <section
      aria-label="Préférences relatives aux cookies"
      className="fixed inset-x-3 bottom-3 z-[80] mx-auto max-w-3xl rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-elevated sm:p-5"
    >
      <h2 className="font-display text-base font-semibold">Mesure d’audience</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Avec votre accord, Google Analytics 4 mesure la fréquentation du site, uniquement pour les visiteurs situés en France.
        Sans accord, aucune mesure Analytics n’est chargée.{" "}
        <Link to="/politique-confidentialite" className="text-primary underline underline-offset-4">
          En savoir plus
        </Link>
      </p>
      <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={() => choose("denied")}>
          Refuser
        </Button>
        <Button type="button" onClick={() => choose("granted")}>
          Accepter
        </Button>
      </div>
    </section>
  );
}
