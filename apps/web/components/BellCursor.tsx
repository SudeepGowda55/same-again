"use client";

import { useEffect, useRef } from "react";

// A service-bell cursor: it leans with movement, lifts over anything
// clickable and rings (with sound rings) on press.
export function BellCursor() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.documentElement.classList.add("has-bell");
    const el = root.current!;
    const bell = el.querySelector<HTMLElement>("[data-bell]")!;
    let x = innerWidth / 2, y = innerHeight / 2, px = x, py = y, tilt = 0, raf = 0, hot = false;
    const move = (e: PointerEvent) => {
      x = e.clientX; y = e.clientY;
      const t = e.target as HTMLElement;
      hot = !!t.closest("a,button,[role=button],input,select,textarea,label");
      el.dataset.hot = hot ? "1" : "";
    };
    const down = () => {
      bell.animate([{ rotate: "0deg" }, { rotate: "-18deg" }, { rotate: "14deg" }, { rotate: "-8deg" }, { rotate: "0deg" }], { duration: 420, easing: "ease-out" });
      for (let i = 0; i < 2; i++) {
        const ring = document.createElement("span");
        ring.className = "absolute left-1/2 top-1/2 h-10 w-10 rounded-full border-2 border-[var(--color-saffron)]";
        ring.style.transform = "translate(-50%,-50%)";
        el.appendChild(ring);
        ring.animate([{ transform: "translate(-50%,-50%) scale(.4)", opacity: 0.9 }, { transform: "translate(-50%,-50%) scale(2.2)", opacity: 0 }], { duration: 600, delay: i * 120, easing: "ease-out" }).onfinish = () => ring.remove();
      }
    };
    const loop = () => {
      px += (x - px) * 0.32; py += (y - py) * 0.32;
      tilt += ((x - px) * 0.9 - tilt) * 0.2;
      el.style.transform = `translate3d(${px}px, ${py}px, 0)`;
      bell.style.transform = `translate(-50%, -78%) rotate(${Math.max(-28, Math.min(28, tilt))}deg) scale(${hot ? 1.25 : 1}) translateY(${hot ? -4 : 0}px)`;
      raf = requestAnimationFrame(loop);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerdown", down);
    loop();
    return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", move); removeEventListener("pointerdown", down); document.documentElement.classList.remove("has-bell"); };
  }, []);
  return (
    <div ref={root} className="pointer-events-none fixed left-0 top-0 z-[100] hidden [@media(hover:hover)_and_(pointer:fine)]:block" aria-hidden>
      <div data-bell className="absolute transition-[filter] duration-200 [transform-origin:50%_100%]">
        <svg width="30" height="26" viewBox="0 0 30 26" fill="none">
          <circle cx="15" cy="3" r="2.2" fill="#ffb21a" />
          <path d="M3 20c0-7 5.4-12.5 12-12.5S27 13 27 20H3z" fill="url(#g)" stroke="#16080d" strokeWidth="1.2" />
          <rect x="1" y="20" width="28" height="3.6" rx="1.8" fill="#fdfcf8" stroke="#16080d" strokeWidth="1.2" />
          <path d="M9 13.5c1.4-1.8 3.3-2.8 5.3-3" stroke="#fff" strokeOpacity=".8" strokeWidth="1.4" strokeLinecap="round" />
          <defs><linearGradient id="g" x1="3" y1="8" x2="27" y2="20"><stop stopColor="#ffd77a" /><stop offset=".55" stopColor="#ffb21a" /><stop offset="1" stopColor="#b56d00" /></linearGradient></defs>
        </svg>
      </div>
    </div>
  );
}
