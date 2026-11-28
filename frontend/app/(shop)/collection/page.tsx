import { Suspense } from "react";
import { GridSkeleton } from "@/components/States";
import { CollectionClient } from "./CollectionClient";

export const metadata = { title: "Collection" };

export default function CollectionPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-5 py-16 md:px-8"><GridSkeleton /></div>}>
      <CollectionClient />
    </Suspense>
  );
}
