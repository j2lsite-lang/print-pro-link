import { describe, it, expect } from "vitest";
import { sizedImage } from "@/lib/hosted-image";

const HOSTED = "https://x.example/functions/v1/product-image/abc/def/photo.jpg";

describe("sizedImage", () => {
  it("demande une version allégée d'une photo produit hébergée", () => {
    expect(sizedImage(HOSTED)).toBe(`${HOSTED}?fm=webp&q=70&w=480`);
    expect(sizedImage(HOSTED, 1000)).toBe(`${HOSTED}?fm=webp&q=70&w=1000`);
  });
  it("laisse intactes les photos déjà dimensionnées et les autres images", () => {
    expect(sizedImage(`${HOSTED}?w=960`)).toBe(`${HOSTED}?w=960`);
    expect(sizedImage("/seo/hero-flyers.jpg")).toBe("/seo/hero-flyers.jpg");
    expect(sizedImage(null)).toBeNull();
  });
});
