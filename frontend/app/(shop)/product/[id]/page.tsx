import { Suspense } from "react";
import { ProductDetail } from "./ProductDetail";

export default function ProductPage() {
  return (
    <Suspense fallback={<div className="mx-auto grid max-w-7xl gap-10 px-5 py-10 md:grid-cols-2 md:px-8"><div className="shimmer aspect-square" /><div className="shimmer h-64" /></div>}>
      <ProductDetail />
    </Suspense>
  );
}
