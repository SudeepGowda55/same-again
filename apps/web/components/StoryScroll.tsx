"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { hero } from "@/lib/heroStore";
import { HeroCanvas } from "./hero/HeroCanvas";
import { SimHud } from "./hero/SimHud";
import { PrintHeadline } from "./PrintHeadline";
import { TLink } from "./TLink";

const CHAPTERS = [
  {
    tag: "find_customer",
    title: "Caller ID first.",
    body: "Before anyone speaks, the bridge looks the number up with GET /customers?filter[phone]=, the first step in Foodics' Call Center guide. The model can't set the phone field, so it can't look up anyone else.",
  },
  {
    tag: "get_last_orders",
    title: "“Same as last time?”",
    body: "The caller's order history loads before the greeting, so Ahmed hears his usual in one line: chicken shawarma meal, extra garlic. No menu read aloud, no hold music.",
  },
  {
    tag: "quote_order",
    title: "Priced by the orders calculator, read back to the caller.",
    body: "The cart goes to /orders_calculator. The exact order body is stored as a quote for five minutes, and the agent reads the 15% VAT-inclusive total from it, never from its own maths.",
  },
  {
    tag: "place_order",
    title: "Only a clear yes prints it.",
    body: "place_order takes a quote id, not items, so nothing can change at the last step. The bridge checks it's the newest quote, read back in the turn just before, and that the caller's next words were a yes. Retries reuse the order UUID, and Foodics' “Duplicate ID.” rule blocks a second order.",
  },
];

export function StoryScroll() {
  const wrap = useRef<HTMLDivElement>(null);
  const [chapter, setChapter] = useState(-1);
  const [intro, setIntro] = useState(1);

  useEffect(() => {
    const state = { p: 0 };
    const tween = gsap.to(state, {
      p: 1, ease: "none",
      scrollTrigger: { trigger: wrap.current, start: "top top", end: "bottom bottom", scrub: 0.8 },
      onUpdate: () => {
        const s = Math.max(0, (state.p - 0.14) / 0.86);
        hero.scroll = s;
        setIntro(Math.max(0, 1 - state.p / 0.1));
        const c = s <= 0.001 ? -1 : Math.min(3, Math.floor(s * 4));
        setChapter((prev) => (prev === c ? prev : c));
      },
    });
    return () => { tween.scrollTrigger?.kill(); tween.kill(); hero.scroll = 0; };
  }, []);

  return (
    <div ref={wrap} className="relative" style={{ height: "520vh" }}>
      <div className="sticky top-0 h-screen overflow-hidden">
        <HeroCanvas />
        {/* hero: the headline is a ticket hanging from the rail, top right */}
        <div className="pointer-events-none absolute inset-0" style={{ opacity: intro, visibility: intro < 0.02 ? "hidden" : "visible" }}>
          <div className="pointer-events-auto absolute right-[4vw] top-[96px] w-[min(92vw,470px)] origin-top animate-[ticket-in_.9s_cubic-bezier(.2,.8,.2,1)] max-md:left-1/2 max-md:right-auto max-md:top-[124px] max-md:-translate-x-1/2">
            <div className="mx-auto h-4 w-24 rounded-b-md bg-gradient-to-b from-[#e6e2e3] to-[#9b9294] shadow-md" />
            <div className="ticket ticket-torn px-7 pt-6 md:px-9 md:pt-8">
              <div className="flex justify-between text-[11px] tracking-wide opacity-60"><span>ORDER BY PHONE</span><span>VAT 15% INCL.</span></div>
              <div className="ticket-rule my-4" />
              <PrintHeadline lines={["Same as", "last time?"]} className="font-[family-name:var(--font-display)] text-[2.7rem] leading-[0.95] tracking-tight text-[var(--color-ink)] md:text-[4.6rem]" delay={350} />
              <p className="mt-5 font-[family-name:var(--font-sans)] text-[15px] leading-relaxed text-[rgba(22,8,13,0.78)]">
                A phone-order voice agent for Foodics restaurants. It knows the caller from caller ID, offers their usual, reads back the total with VAT, and puts the order on the branch screen only after a clear yes.
              </p>
              <div className="ticket-rule my-5" />
              <div className="flex flex-wrap gap-3 font-[family-name:var(--font-sans)]">
                <TLink href="/call" className="btn btn-saffron">Place a test call <span aria-hidden>→</span></TLink>
                <TLink href="/cashier" className="btn bg-[var(--color-ink)] text-[var(--color-paper)]">Open the cashier screen</TLink>
              </div>
            </div>
          </div>
          <div className="pointer-events-auto absolute bottom-6 left-[4vw] max-md:hidden"><SimHud /></div>
          <div className="absolute bottom-6 right-[4vw] font-[family-name:var(--font-ticket)] text-[11px] text-[rgba(255,227,234,0.55)] max-md:hidden">scroll · follow one call ↓</div>
        </div>

        {/* story chapters */}
        {CHAPTERS.map((c, i) => (
          <div key={c.tag} className={`absolute top-1/2 w-[min(90vw,440px)] -translate-y-1/2 transition-all duration-700 ${i % 2 ? "left-[5vw]" : "right-[5vw]"} max-md:left-1/2 max-md:right-auto max-md:top-auto max-md:bottom-6 max-md:-translate-x-1/2 max-md:translate-y-0 ${chapter === i ? "opacity-100" : "pointer-events-none translate-y-[-40%] opacity-0"}`}>
            <div className="ticket ticket-torn px-7 pt-6">
              <div className="flex items-center justify-between text-[11px] opacity-60"><span>TOOL CALL</span><span>{c.tag}()</span></div>
              <div className="ticket-rule my-3" />
              <h2 className="font-[family-name:var(--font-display)] text-[2rem] leading-tight text-[var(--color-ink)] md:text-[2.4rem]">{c.title}</h2>
              <p className="mt-3 font-[family-name:var(--font-sans)] text-[15px] leading-relaxed text-[rgba(22,8,13,0.78)]">{c.body}</p>
            </div>
          </div>
        ))}
        <div className="absolute left-1/2 top-[112px] max-md:top-[128px] flex -translate-x-1/2 gap-2" style={{ opacity: chapter >= 0 ? 1 : 0 }} aria-hidden>
          {CHAPTERS.map((c, i) => <span key={c.tag} className={`h-1.5 rounded-full transition-all duration-500 ${i <= chapter ? "w-10 bg-[var(--color-saffron)]" : "w-5 bg-[rgba(255,227,234,0.25)]"}`} />)}
        </div>
      </div>
    </div>
  );
}
