"use client";

import { useEffect, useRef, useState } from "react";
import { PrintHeadline } from "@/components/PrintHeadline";
import { TLink } from "@/components/TLink";

type Order = {
  id: string; reference: string; status: number; total_price: number; created_at: string; type: number;
  customer: { name: string; phone: string } | null;
  products: { product: { name: string }; quantity: number; total_price: number; options: { modifier_option: { name: string }; quantity: number }[] }[];
};
type Branch = { id: string; name: string; receives_online_orders: boolean };

const STATUS: Record<number, [string, string]> = { 1: ["Pending", "var(--color-saffron)"], 2: ["Active", "var(--color-mint)"], 3: ["Declined", "var(--color-chilli)"], 4: ["Closed", "rgba(22,8,13,.45)"] };
const ago = (ts: string) => {
  const s = Math.max(0, (Date.now() - new Date(ts.replace(" ", "T") + "Z").getTime()) / 1000);
  return s < 60 ? `${Math.floor(s)}s ago` : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`;
};

export default function Cashier() {
  const [branch, setBranch] = useState("9a1f03c2");
  const [branches, setBranches] = useState<Branch[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [, tick] = useState(0);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    seen.current = null;
    let stop = false;
    const load = async () => {
      try {
        const d = await fetch(`/api/cashier?branch=${branch}`, { cache: "no-store" }).then((r) => r.json());
        if (stop) return;
        setBranches(d.branches);
        const ids = new Set<string>(d.orders.map((o: Order) => o.id));
        if (seen.current) {
          const added = [...ids].filter((id) => !seen.current!.has(id));
          if (added.length) {
            setFresh((f) => new Set([...f, ...added]));
            setTimeout(() => setFresh((f) => { const n = new Set(f); added.forEach((a) => n.delete(a)); return n; }), 6000);
          }
        }
        seen.current = ids;
        setOrders(d.orders);
      } catch { /* keep the last screen */ }
    };
    load();
    const t = setInterval(load, 2000);
    const c = setInterval(() => tick((x) => x + 1), 1000);
    return () => { stop = true; clearInterval(t); clearInterval(c); };
  }, [branch]);

  const pending = orders.filter((o) => o.status === 1);
  const history = orders.filter((o) => o.status !== 1).slice(0, 8);
  const b = branches.find((x) => x.id === branch);

  return (
    <main className="mx-auto max-w-[1400px] px-5 pb-24 pt-32 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <span className="eyebrow-dot text-[var(--color-saffron)]">branch screen · refreshes every 2 s</span>
          <PrintHeadline lines={[`${b?.name ?? "Olaya"} · phone orders`]} className="mt-3 font-[family-name:var(--font-display)] text-4xl md:text-6xl" />
        </div>
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Branch">
          {branches.map((x) => (
            <button key={x.id} role="tab" aria-selected={x.id === branch} onClick={() => setBranch(x.id)}
              className={`rounded-full border px-4 py-2 text-sm transition ${x.id === branch ? "border-[var(--color-saffron)] bg-[rgba(255,178,26,0.12)]" : "border-[rgba(255,227,234,0.2)] hover:border-[rgba(255,227,234,0.5)]"}`}>
              {x.name} {!x.receives_online_orders && <span className="ml-1 text-xs opacity-60">· no phone orders</span>}
            </button>
          ))}
          <TLink href="/call" className="btn btn-saffron ml-2">Place a call →</TLink>
        </div>
      </div>

      {/* the rail */}
      <section className="relative mt-12" aria-label="Pending orders">
        <div className="relative z-10 h-5 rounded-full bg-gradient-to-b from-[#f2eff0] via-[#bdb5b7] to-[#7d7476] shadow-[0_10px_30px_-10px_rgba(0,0,0,.6)]">
          <div className="absolute inset-x-6 bottom-0.5 h-1.5 rounded-full bg-[radial-gradient(circle_at_4px_3px,#fff_2.2px,#6a6163_2.8px)] bg-[length:12px_6px]" />
        </div>
        <div data-lenis-prevent className="-mt-1 flex min-h-[340px] gap-5 overflow-x-auto px-4 pb-8 pt-1">
          {pending.length === 0 && (
            <div className="mt-16 w-full text-center text-[rgba(255,227,234,0.55)]">
              {b && !b.receives_online_orders ? "This branch doesn't take phone or online orders, so the agent sends callers to Olaya." : "No pending phone orders. Place a call and watch the ticket drop here."}
            </div>
          )}
          {pending.map((o) => (
            <article key={o.id} data-testid="cashier-ticket" className={`ticket ticket-torn w-[260px] shrink-0 origin-top px-5 pt-4 text-sm ${fresh.has(o.id) ? "animate-[drop_.9s_cubic-bezier(.3,1.6,.5,1)] ring-4 ring-[var(--color-mint)]" : "animate-[sway_6s_ease-in-out_infinite]"}`}>
              <div className="mx-auto -mt-6 mb-2 h-4 w-14 rounded-b bg-gradient-to-b from-[#e6e2e3] to-[#9b9294]" />
              <div className="flex items-center justify-between text-xs"><span className="font-bold" style={{ color: STATUS[o.status]?.[1] }}>● {STATUS[o.status]?.[0]}</span><span className="opacity-60">{ago(o.created_at)}</span></div>
              <div className="mt-1 text-4xl font-bold">#{o.reference}</div>
              <div className="text-xs opacity-70">PICKUP · {o.customer ? `${o.customer.name} · +966 ${o.customer.phone}` : "new caller"}</div>
              <div className="ticket-rule my-3" />
              {o.products.map((p, i) => (
                <div key={i} className="py-0.5">
                  <div className="flex justify-between gap-2"><span>{p.quantity}x {p.product.name}</span><span>{p.total_price.toFixed(2)}</span></div>
                  {p.options.map((x, j) => <div key={j} className="pl-4 text-xs opacity-70">+ {x.modifier_option.name}{x.quantity > 1 ? ` x${x.quantity}` : ""}</div>)}
                </div>
              ))}
              <div className="ticket-rule my-3" />
              <div className="flex justify-between font-bold"><span>TOTAL SAR</span><span>{o.total_price.toFixed(2)}</span></div>
              <div className="mt-1 text-[10px] opacity-55">VAT 15% included · source: API (phone agent)</div>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-6" aria-label="Earlier orders">
        <h2 className="font-[family-name:var(--font-ticket)] text-xs tracking-wide text-[rgba(255,227,234,0.6)]">EARLIER ORDERS (FAKE HISTORY)</h2>
        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
          {history.map((o) => (
            <div key={o.id} className="panel flex items-center justify-between px-4 py-3 text-sm">
              <span className="font-[family-name:var(--font-ticket)]">#{o.reference}</span>
              <span className="flex-1 truncate px-4 text-[rgba(255,227,234,0.75)]">{o.customer?.name} · {o.products.map((p) => `${p.quantity}x ${p.product.name}`).join(", ")}</span>
              <span className="tabular-nums">{o.total_price.toFixed(2)} SAR</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
