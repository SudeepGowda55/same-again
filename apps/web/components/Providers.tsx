"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { BellCursor } from "./BellCursor";

gsap.registerPlugin(ScrollTrigger);

const LABELS: Record<string, string> = { "/": "Story", "/call": "Place a call", "/cashier": "Cashier screen", "/how": "How it works" };
const Nav = createContext<(href: string) => void>(() => {});
export const useTicketNav = () => useContext(Nav);

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const overlay = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const busy = useRef(false);
  const pending = useRef<string | null>(null);
  const [lenis, setLenis] = useState<Lenis | null>(null);

  useEffect(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const l = new Lenis({ duration: 1.1, smoothWheel: !reduce });
    l.on("scroll", ScrollTrigger.update);
    const tick = (t: number) => l.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    (window as unknown as { __lenis: Lenis }).__lenis = l;
    setLenis(l);
    return () => { gsap.ticker.remove(tick); l.destroy(); };
  }, []);

  // Ticket transition: a ticket feeds down over the page with the
  // destination printed on it, the route changes underneath, then it tears
  // off along the perforation and drops away.
  const go = useCallback((href: string) => {
    if (busy.current || href === path) return;
    const el = overlay.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) { router.push(href); return; }
    busy.current = true;
    pending.current = href;
    if (label.current) label.current.textContent = LABELS[href] ?? href;
    const paper = el.querySelector<HTMLElement>("[data-paper]")!;
    const lines = el.querySelectorAll<HTMLElement>("[data-line]");
    gsap.set(el, { display: "block" });
    gsap.timeline()
      .fromTo(paper, { yPercent: -102 }, { yPercent: 0, duration: 0.55, ease: "steps(14)" })
      .fromTo(lines, { clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0% 0 0)", duration: 0.25, stagger: 0.06, ease: "none" }, "-=0.2")
      .add(() => router.push(href));
  }, [path, router]);

  useEffect(() => {
    if (!pending.current) return;
    pending.current = null;
    lenis?.scrollTo(0, { immediate: true });
    ScrollTrigger.refresh();
    const el = overlay.current!;
    const paper = el.querySelector<HTMLElement>("[data-paper]")!;
    gsap.timeline({ onComplete: () => { gsap.set(el, { display: "none" }); gsap.set(paper, { clearProps: "all" }); busy.current = false; } })
      .to(paper, { rotate: 4, transformOrigin: "0% 0%", duration: 0.12, ease: "power2.out" }, 0.15)
      .to(paper, { yPercent: 115, rotate: -6, duration: 0.6, ease: "power3.in" });
  }, [path, lenis]);

  return (
    <Nav.Provider value={go}>
      {children}
      <BellCursor />
      <div ref={overlay} className="pointer-events-none fixed inset-0 z-[90] hidden" aria-hidden>
        <div data-paper className="ticket ticket-torn absolute inset-x-[6vw] top-0 h-[104vh] px-[6vw] pt-[22vh]">
          <div data-line className="text-sm opacity-60">SAME AGAIN · ROUTE TICKET</div>
          <div data-line className="ticket-rule my-6" />
          <div data-line className="font-[family-name:var(--font-display)] text-6xl italic md:text-8xl"><span ref={label} /></div>
          <div data-line className="mt-6 text-sm opacity-60">printing… keep the line open</div>
        </div>
      </div>
    </Nav.Provider>
  );
}
