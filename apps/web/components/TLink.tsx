"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { useTicketNav } from "./Providers";

export function TLink({ href, onClick, ...rest }: ComponentProps<typeof Link> & { href: string }) {
  const go = useTicketNav();
  return (
    <Link
      href={href}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || href.startsWith("http")) return;
        e.preventDefault();
        go(href);
      }}
    />
  );
}
