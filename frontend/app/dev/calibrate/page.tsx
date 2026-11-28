import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalibrateLoader } from "./CalibrateLoader";

export const metadata = { title: "Fit calibration (dev)" };

/** Dev-only tool: measures real bangle fit on reference photos. Not available in production. */
export default function CalibratePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <CalibrateLoader />
    </Suspense>
  );
}
