"use client";

import dynamic from "next/dynamic";

const Calibrate = dynamic(() => import("./Calibrate"), { ssr: false });

export function CalibrateLoader() {
  return <Calibrate />;
}
