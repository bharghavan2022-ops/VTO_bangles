import { Suspense } from "react";
import { StudioLoader } from "./StudioLoader";

export const metadata = { title: "Try-on studio" };

export default function TryOnPage() {
  return (
    <Suspense fallback={<div className="fixed inset-0 bg-noir" />}>
      <StudioLoader />
    </Suspense>
  );
}
