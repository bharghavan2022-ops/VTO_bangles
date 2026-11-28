import type { Category, MetalId, Product, Variant } from "./types";

export const money = (v: number, currency = "USD") =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(v);

export const CATEGORY_LABEL: Record<Category, string> = {
  bangles: "Bangles & Bracelets",
  earrings: "Earrings",
  necklaces: "Necklaces",
  rings: "Rings",
};

export const METAL_SWATCH: Record<MetalId, string> = {
  "yellow-gold": "linear-gradient(135deg,#f7e2a6,#d4a64a 55%,#f3d58a)",
  "rose-gold": "linear-gradient(135deg,#f6d3c4,#c98b72 55%,#efc0ab)",
  "white-gold": "linear-gradient(135deg,#f4f3ef,#bdbbb5 55%,#e9e7e1)",
  platinum: "linear-gradient(135deg,#ecebea,#a9a8a6 55%,#dddcda)",
  silver: "linear-gradient(135deg,#f2f2f2,#b8b8b8 55%,#e4e4e4)",
};

export const METAL_SHORT: Record<MetalId, string> = {
  "yellow-gold": "Yellow gold",
  "rose-gold": "Rose gold",
  "white-gold": "White gold",
  platinum: "Platinum",
  silver: "Silver",
};

/** Distinct metals offered by a product, in catalogue order. */
export const metalsOf = (p: Product): MetalId[] => [...new Set(p.variants.map((v) => v.metal))];

export const sizesOf = (p: Product): string[] => [...new Set(p.variants.map((v) => v.size).filter(Boolean) as string[])];

export function pickVariant(p: Product, metal?: MetalId, size?: string | null): Variant {
  return (
    p.variants.find((v) => v.metal === metal && (size == null || v.size === size)) ??
    p.variants.find((v) => v.metal === metal) ??
    p.variants[0]
  );
}

export const sizeLabel = (s: string) => s.replace("US-", "US ").replace(/^(\d)-(\d)$/, "$1.$2″");
