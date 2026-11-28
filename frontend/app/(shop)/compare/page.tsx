import { Suspense } from "react";
import { CompareClient } from "./CompareClient";

export const metadata = { title: "Compare" };

export default function ComparePage() {
  return (
    <Suspense>
      <CompareClient />
    </Suspense>
  );
}
