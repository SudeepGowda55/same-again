"use client";

import { useEffect, useRef, type ElementType } from "react";

// Thermal-print headline: each line is printed left to right behind a
// glowing print head, as if the receipt printer were writing it.
export function PrintHeadline({ lines, as: Tag = "h1", className = "", delay = 0 }: { lines: string[]; as?: ElementType; className?: string; delay?: number }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const rows = [...el.querySelectorAll<HTMLElement>("[data-row]")];
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { rows.forEach((r) => (r.style.clipPath = "none")); return; }
    const play = () => rows.forEach((row, i) => {
      const ink = row.querySelector<HTMLElement>("[data-ink]")!;
      const head = row.querySelector<HTMLElement>("[data-head]")!;
      const t = { duration: 520 + row.textContent!.length * 14, delay: delay + i * 380, easing: "steps(18, end)", fill: "forwards" as const };
      ink.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)" }], t);
      head.animate([{ left: "0%", opacity: 1 }, { left: "100%", opacity: 1 }, { left: "100%", opacity: 0 }], { ...t, easing: "steps(18, end)" });
      ink.animate([{ filter: "blur(0.6px)", opacity: 0.75 }, { filter: "blur(0)", opacity: 1 }], { duration: 500, delay: t.delay + t.duration, fill: "forwards" });
    });
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { play(); io.disconnect(); } }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [delay]);
  return (
    <Tag ref={ref} className={className} aria-label={lines.join(" ")}>
      {lines.map((l, i) => (
        <span key={i} data-row className="relative block w-fit" aria-hidden>
          <span data-ink className="block [clip-path:inset(0_100%_0_0)]">{l}</span>
          <span data-head className="absolute top-[8%] h-[84%] w-[3px] -translate-x-1/2 rounded bg-[var(--color-saffron)] opacity-0 shadow-[0_0_18px_4px_rgba(255,178,26,.7)]" />
        </span>
      ))}
    </Tag>
  );
}
