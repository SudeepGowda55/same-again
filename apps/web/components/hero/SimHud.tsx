"use client";

import { useEffect, useState } from "react";
import { hero, SIM_CALL } from "@/lib/heroStore";

const STEPS = [
  { until: 1.8, line: 0, tool: "find_customer · get_last_orders" },
  { until: 3.6, line: 1, tool: "get_menu" },
  { until: 5.6, line: 2, tool: "quote_order → /orders_calculator" },
  { until: 6.8, line: 3, tool: "bridge: clear yes right after the quote" },
  { until: 99, line: 4, tool: "place_order → POST /orders" },
];

// Live caption of the simulated call, synced to the 3D timeline.
export function SimHud() {
  const [i, setI] = useState(0);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const k = STEPS.findIndex((s) => hero.simPhase < s.until);
      setI((prev) => (prev === k ? prev : k));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);
  const step = STEPS[Math.max(i, 0)];
  const line = SIM_CALL.lines[step.line];
  return (
    <div className="panel w-[min(92vw,380px)] p-4 font-[family-name:var(--font-ticket)] text-[13px]" aria-live="polite">
      <div className="flex items-center justify-between text-[11px] text-[rgba(255,227,234,0.6)]">
        <span className="flex items-center gap-2"><span className="h-2 w-2 animate-[blink_1.2s_infinite] rounded-full bg-[var(--color-chilli)]" />Simulation · a fake call, replayed</span>
        <span>{SIM_CALL.caller}</span>
      </div>
      <p key={i} className="mt-3 min-h-[3.2em] animate-[ticket-in_.4s_ease-out] leading-snug">
        <span className={line.who === "agent" ? "text-[var(--color-saffron)]" : "text-[var(--color-mint)]"}>{line.who === "agent" ? "Agent" : "Ahmed"}:</span>{" "}
        <span className="text-[var(--color-blush)]">{line.text}</span>
      </p>
      <div className="mt-2 border-t border-dashed border-[rgba(255,227,234,0.2)] pt-2 text-[11px] text-[rgba(255,227,234,0.55)]">tool: {step.tool}</div>
    </div>
  );
}
