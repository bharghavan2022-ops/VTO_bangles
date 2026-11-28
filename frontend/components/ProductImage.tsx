"use client";

import { useEffect, useState } from "react";
import type { MetalId, Product } from "@/lib/types";

/** Studio render of the product's 3D model (demo stand-in for real product photography). */
export function ProductImage({ product, metal, px = 560, className = "" }: { product: Product; metal?: MetalId; px?: number; className?: string }) {
  const m = metal ?? product.variants[0].metal;
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    import("@/features/render/studio").then(({ productThumbnail }) =>
      productThumbnail(product, m, px).then((u) => alive && setSrc(u)),
    );
    return () => {
      alive = false;
    };
  }, [product, m, px]);

  return (
    <div className={`relative overflow-hidden bg-ivory ${className}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={`${product.name} in ${m.replace("-", " ")}`} className="h-full w-full object-contain" draggable={false} />
      ) : (
        <div className="shimmer absolute inset-0" aria-hidden />
      )}
    </div>
  );
}
