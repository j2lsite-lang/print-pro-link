import { beforeEach, describe, expect, it } from 'vitest';
import { readQuoteOrigin, saveQuoteOrigin, productUrlFor, originSummary, publicUrl } from './quote-origin';
import { buildNotificationHtml, buildNotificationText, buildConfirmationHtml } from '../../supabase/functions/_shared/quote-email';

const origin = {
  sku: 'garden-signs', productName: 'Panneaux de jardin',
  productUrl: 'https://j2lprint.fr/products/garden-signs', quantity: 1, copies: 50,
  options: { Dimensions: '60 × 40 cm', Support: 'Dibond', Impression: 'Recto verso', Accessoires: 'Piquets', Finition: 'Mat' },
  configuration: { copies: 50, size: '600x400', material: 'dibond', sides: 'double', accessories: 'stakes' },
};

describe('origine des demandes de devis', () => {
  beforeEach(() => sessionStorage.clear());
  it('conserve la fiche et la sélection après navigation vers le formulaire et relecture', () => {
    saveQuoteOrigin(origin);
    window.history.replaceState({}, '', '/#devis');
    expect(readQuoteOrigin()).toEqual(origin);
    expect(originSummary(readQuoteOrigin())).toContain('Fiche produit : https://j2lprint.fr/products/garden-signs');
    expect(originSummary(readQuoteOrigin())).toContain("Quantité d'impression : 50 exemplaires");
    expect(originSummary(readQuoteOrigin())).not.toContain('{');
  });
  it('rend le vrai lien produit cliquable dans le contenu envoyé par e-mail', () => {
    const payload = { type: 'devis' as const, pageUrl: origin.productUrl, items: [origin] };
    const html = buildNotificationHtml(payload, {});
    const text = buildNotificationText(payload, {});
    expect(html).toContain('href="https://j2lprint.fr/products/garden-signs"');
    expect(html).not.toContain('/#devis');
    expect(text).toContain('Fiche : https://j2lprint.fr/products/garden-signs');
    expect(text).toContain('Reference : garden-signs');
    expect(text).toContain("Quantite d'impression : 50 exemplaires");
    expect(html).toContain('50 exemplaires');
    for (const value of Object.values(origin.options)) expect(text).toContain(value);
    // La configuration technique du fournisseur n'apparaît jamais dans un e-mail.
    for (const out of [html, text]) { expect(out).not.toContain('600x400'); expect(out).not.toContain('"copies"'); }
  });
  it('garde un lien distinct pour chaque produit du panier', () => {
    const html = buildNotificationHtml({ items: [origin, { sku: 'flyers', productName: 'Flyers', copies: 100 }] }, {});
    expect(html).toContain('href="https://j2lprint.fr/products/garden-signs"');
    expect(html).toContain('href="https://j2lprint.fr/products/flyers"');
  });
  it('refuse une URL de formulaire ou étrangère et utilise la référence fournisseur', () => {
    expect(productUrlFor('garden-signs', 'https://j2lprint.fr/#devis')).toBe(origin.productUrl);
    expect(productUrlFor('garden-signs', 'https://example.com/products/garden-signs')).toBe(origin.productUrl);
    expect(productUrlFor(undefined, 'javascript:alert(1)')).toBe('');
  });
  it('traduit ou retire les options techniques et affiche le tarif enregistré', () => {
    const item = { sku: 'businesscards', productName: 'Carte de visite', quantity: 1, copies: 250, lineTotalHt: 31.5,
      options: { Format: '85 x 55 mm', 'Coins arrondis': 'yes', sheet_size: 'indigo_320w_460h', plano_delivery: 'yes', Exemplaires: '250' } };
    const html = buildNotificationHtml({ type: 'devis', items: [item] }, {});
    expect(html).toContain('Coins arrondis : <strong>Oui</strong>');
    expect(html).toContain('250 exemplaires');
    expect(html).toContain('31,50 € HT');
    expect(html).not.toMatch(/sheet_size|indigo|plano_delivery/);
    const client = buildConfirmationHtml({ type: 'devis', items: [item], productsTotalHt: 31.5 }, 'Léa');
    expect(client).toContain('Quantité : 250 exemplaires');
    expect(client).toContain('Tarif : 31,50 € HT');
    expect(client).not.toMatch(/estimat/i);
    expect(client).not.toMatch(/sheet_size|indigo/);
  });
  it('chiffre livraison, total HT, TVA et total TTC sans mention estimative', () => {
    const payload = { type: 'devis' as const, items: [{ sku: 'flyers', productName: 'Flyer', copies: 10, lineTotalHt: 29.1 }], productsTotalHt: 47.1, shippingHt: 9.14, estimatedTotalHt: 56.24, vatAmount: 11.25, estimatedTotalTtc: 67.49, vatRate: 0.2 };
    for (const out of [buildNotificationHtml(payload, {}), buildConfirmationHtml(payload, 'Léa')]) {
      expect(out).toContain('9,14 € HT');
      expect(out).toContain('56,24 € HT');
      expect(out).toContain('11,25 €');
      expect(out).toContain('67,49 € TTC');
      expect(out).not.toMatch(/estimat|calculée sur devis|confirmer sur devis/i);
    }
  });
  it("demande envoyée avec le seul e-mail : totaux estimatifs des produits, livraison précisée ensuite", () => {
    const payload = { type: 'devis' as const, email: 'client@exemple.fr', items: [{ sku: 'flyers', productName: 'Flyers', copies: 50, lineTotalHt: 72 }], productsTotalHt: 72, shippingHt: null, shippingOnContact: true, vatRate: 0.2 };
    for (const out of [buildNotificationHtml(payload, {}), buildConfirmationHtml(payload, '')]) {
      expect(out).toContain('Total estimatif HT');
      expect(out).toContain('72,00 €');
      expect(out).toContain('14,40 €');
      expect(out).toContain('86,40 € TTC');
      expect(out).toContain('Précisés par J2L Print lors de la finalisation du devis');
      expect(out).not.toContain('Non disponible pour cette destination');
    }
    expect(buildNotificationHtml(payload, {})).toContain('client@exemple.fr');
  });

  it("n'écrit jamais une adresse locale ou de prévisualisation dans un e-mail", () => {
    expect(publicUrl('http://localhost:8080/products/flyers?__lovable_token=x&a=1')).toBe('https://j2lprint.fr/products/flyers?a=1');
    const html = buildNotificationHtml({ type: 'callback', name: 'Test', phone: '0600000000', pageUrl: 'http://localhost:8080/cart' }, {});
    expect(html).toContain('https://j2lprint.fr/cart');
    expect(html).not.toContain('localhost');
    expect(html).toContain('NOUVELLE DEMANDE DE RAPPEL');
    // Mise en page mobile : aucune largeur fixe ni colonne de libellés.
    expect(html).not.toMatch(/[^-]width:640px|width:150px/);
  });
  it('ne fabrique pas de produit pour un formulaire général sans origine', () => {
    expect(readQuoteOrigin()).toBeNull();
    expect(originSummary(null)).toBe('');
  });
});