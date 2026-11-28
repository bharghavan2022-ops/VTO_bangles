import { Suspense } from "react";
import { AboutClient } from "./AboutClient";

export const metadata = { title: "How the try-on works" };

export default function AboutPage() {
  return (
    <Suspense>
      <AboutClient />
    </Suspense>
  );
}
