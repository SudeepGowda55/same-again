"use client";

import { useEffect } from "react";

// Magnetic pull and press ripple for every .btn on the page.
export function Press() {
  useEffect(() => {
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
    const move = (e: PointerEvent) => {
      if (!fine) return;
      document.querySelectorAll<HTMLElement>(".btn").forEach((b) => {
        const r = b.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        const near = Math.hypot(dx, dy) < Math.max(r.width, 90);
        b.style.transform = near ? `translate(${dx * 0.18}px, ${dy * 0.25}px)` : "";
      });
    };
    const down = (e: PointerEvent) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>(".btn");
      if (!b) return;
      const r = b.getBoundingClientRect();
      const s = document.createElement("span");
      const size = Math.max(r.width, r.height) * 2.2;
      s.className = "ripple";
      Object.assign(s.style, { left: `${e.clientX - r.left}px`, top: `${e.clientY - r.top}px`, width: `${size}px`, height: `${size}px` });
      b.appendChild(s);
      setTimeout(() => s.remove(), 650);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerdown", down);
    return () => { removeEventListener("pointermove", move); removeEventListener("pointerdown", down); };
  }, []);
  return null;
}
