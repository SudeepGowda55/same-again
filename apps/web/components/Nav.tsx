"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { SITE } from "@/lib/site";
import { TLink } from "./TLink";

const LINKS = [
  { href: "/", label: "Story" },
  { href: "/call", label: "Place a call" },
  { href: "/cashier", label: "Cashier" },
  { href: "/how", label: "How it works" },
];

export function GithubButton() {
  return (
    <a href={SITE.repo} target="_blank" rel="noreferrer" aria-label="GitHub repository" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[rgba(255,227,234,0.25)] text-[rgba(255,227,234,0.7)] transition hover:border-[rgba(255,227,234,0.6)] hover:text-white">
      <svg width="18" height="18" viewBox="0 0 16 16" fill="currentColor" aria-hidden><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" /></svg>
    </a>
  );
}

export function Nav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="fixed inset-x-0 top-0 z-50 bg-[var(--color-pom-ink)]/85 backdrop-blur">
      <div className="bg-[var(--color-pom-ink)] py-1.5 text-center font-[family-name:var(--font-ticket)] text-[11px] tracking-wide text-[var(--color-saffron)]">
        {SITE.disclaimer} Fake restaurant, fake data.
      </div>
      <nav className="mx-auto flex max-w-[1400px] items-center gap-6 px-5 py-4 md:px-8">
        <TLink href="/" className="flex items-center gap-2.5" aria-label="Same Again home">
          <span className="ticket grid h-8 w-6 place-items-center rounded-[2px] text-[9px] font-bold leading-none">x2</span>
          <span className="font-[family-name:var(--font-display)] text-[1.35rem] italic tracking-tight">Same Again</span>
        </TLink>
        <div className="ml-auto hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <TLink key={l.href} href={l.href} className={`relative px-3 py-2 text-sm transition ${path === l.href ? "text-white" : "text-[rgba(255,227,234,0.65)] hover:text-white"}`}>
              {l.label}
              {path === l.href && <span className="absolute inset-x-3 -bottom-0.5 h-[3px] bg-[radial-gradient(circle_at_2px_1.5px,var(--color-saffron)_1.4px,transparent_1.6px)] bg-[length:6px_3px]" />}
            </TLink>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2 md:ml-2">
          <GithubButton />
          <button className="grid h-10 w-10 place-items-center rounded-full border border-[rgba(255,227,234,0.25)] md:hidden" aria-label="Menu" onClick={() => setOpen((o) => !o)}>
            <span className="block h-[1.5px] w-4 bg-current shadow-[0_5px_0_currentColor,0_-5px_0_currentColor]" />
          </button>
        </div>
      </nav>
      {open && (
        <div className="mx-4 rounded-md bg-[var(--color-pom-ink)] p-3 md:hidden">
          {LINKS.map((l) => (
            <TLink key={l.href} href={l.href} onClick={() => setOpen(false)} className="block px-3 py-3 text-base">{l.label}</TLink>
          ))}
        </div>
      )}
    </header>
  );
}
