/** Opens the shared "Être rappelé" form, optionally prefilled with the product being viewed. */
export const CALLBACK_EVENT = "open-callback";
export function openCallback(subject?: string): void {
  window.dispatchEvent(new CustomEvent(CALLBACK_EVENT, { detail: { subject } }));
}
