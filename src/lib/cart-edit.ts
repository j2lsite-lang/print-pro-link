/** In-app path of the product page a quote-basket line came from, so the customer can reconfigure it. */
export function cartEditPath(item: { sku: string; productUrl?: string }): string | null {
  try {
    if (item.productUrl) {
      const u = new URL(item.productUrl);
      if (u.pathname.startsWith("/products/")) return u.pathname + u.search;
    }
  } catch { /* fall back to the reference */ }
  return item.sku ? `/products/${encodeURIComponent(item.sku)}` : null;
}
