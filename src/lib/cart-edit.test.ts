import { describe, expect, it } from "vitest";
import { cartEditPath } from "./cart-edit";

describe("cartEditPath", () => {
  it("returns the product page the line came from", () => {
    expect(cartEditPath({ sku: "flyers", productUrl: "https://j2lprint.fr/products/flyers" })).toBe("/products/flyers");
  });
  it("falls back to the reference when the stored address is not a product page", () => {
    expect(cartEditPath({ sku: "flyers", productUrl: "https://j2lprint.fr/#devis" })).toBe("/products/flyers");
    expect(cartEditPath({ sku: "flyers" })).toBe("/products/flyers");
  });
});
