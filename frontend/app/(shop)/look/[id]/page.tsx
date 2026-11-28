import { Suspense } from "react";
import { LookClient } from "./LookClient";

export const metadata = { title: "A shared look" };

export default function LookPage() {
  return (
    <Suspense>
      <LookClient />
    </Suspense>
  );
}
