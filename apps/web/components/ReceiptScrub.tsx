"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// The quote from the story, printed line by line as you scroll. Totals use
// the same tax-inclusive formula as the mock's orders_calculator.
const LINES = [
  { name: "Chicken shawarma meal", qty: 2, unit: 24 },
  { name: "  + Extra garlic", qty: 2, unit: 1 },
  { name: "Water", qty: 1, unit: 2 },
];
const total = LINES.reduce((s, l) => s + l.qty * l.unit, 0);
const vat = total - total / 1.15;

export function ReceiptScrub() {
  const ref = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    const st = ScrollTrigger.create({ trigger: ref.current, start: "top 75%", end: "bottom 60%", scrub: true, onUpdate: (s) => setP(s.progress) });
    return () => st.kill();
  }, []);
  const shown = Math.floor(p * (LINES.length + 2.999));
  const running = LINES.slice(0, Math.min(shown, LINES.length)).reduce((s, l) => s + l.qty * l.unit, 0);
  return (
    <section ref={ref} className="mx-auto grid max-w-[1200px] items-center gap-12 px-6 py-32 md:grid-cols-[1fr_420px]">
      <div>
        <span className="eyebrow-dot text-[var(--color-saffron)]">the read-back</span>
        <h2 className="mt-4 font-[family-name:var(--font-display)] text-5xl leading-[1.02] md:text-6xl">The total the caller hears is the total the calculator returned.</h2>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-[rgba(255,227,234,0.78)]">
          Saudi menu prices include 15% VAT, so the tax inside {total.toFixed(2)} SAR is {total.toFixed(2)} − {total.toFixed(2)} ÷ 1.15 = {vat.toFixed(2)}. The agent doesn&apos;t do that sum. It reads the number the calculator returned, and the same stored body is what gets posted to /orders.
        </p>
      </div>
      <div className="ticket ticket-torn mx-auto w-full max-w-[420px] px-8 pt-7 text-[15px]">
        <div className="text-center font-bold">DEMO SHAWARMA HOUSE (FAKE)</div>
        <div className="text-center text-xs opacity-60">quote q_7db813fb · pickup · Olaya</div>
        <div className="ticket-rule my-4" />
        {LINES.map((l, i) => (
          <div key={l.name} className={`flex justify-between py-1 transition-all duration-300 ${i < shown ? "opacity-100" : "translate-y-1 opacity-0"}`}>
            <span className="whitespace-pre">{l.name.startsWith(" ") ? l.name : `${l.qty}x ${l.name}`}</span>
            <span>{(l.qty * l.unit).toFixed(2)}</span>
          </div>
        ))}
        <div className="ticket-rule my-4" />
        <div className={`flex justify-between transition-opacity duration-300 ${shown > LINES.length ? "opacity-100" : "opacity-20"}`}><span>VAT 15% incl.</span><span>{(running - running / 1.15).toFixed(2)}</span></div>
        <div className="mt-2 flex justify-between text-xl font-bold"><span>TOTAL SAR</span><span className="tabular-nums">{running.toFixed(2)}</span></div>
        <div className={`mt-5 text-center text-sm transition-all duration-500 ${shown > LINES.length + 1 ? "scale-100 opacity-100" : "scale-90 opacity-0"}`}>
          <span className="inline-block -rotate-6 border-[3px] border-[#0e9f6e] px-3 py-1 font-bold tracking-widest text-[#0e9f6e]">“SHALL I PLACE IT?”</span>
        </div>
      </div>
    </section>
  );
}
