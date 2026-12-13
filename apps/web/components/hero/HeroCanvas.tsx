"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

const load = () => import("./HeroScene");
if (typeof window !== "undefined") void load();
const HeroScene = dynamic(load, { ssr: false });

export function HeroCanvas() {
  const [ready, setReady] = useState(false);
  return (
    <div className={`absolute inset-0 transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"}`}>
      <HeroScene onReady={() => setReady(true)} />
    </div>
  );
}
