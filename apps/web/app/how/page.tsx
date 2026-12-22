"use client";

import { useEffect, useState } from "react";
import { PrintHeadline } from "@/components/PrintHeadline";
import { Footer } from "@/components/Footer";
import { SITE } from "@/lib/site";

const NODES = [
  { id: "browser", x: 40, y: 40, w: 200, label: "Browser", sub: "Next.js call page", body: "Records the caller with MediaRecorder and simple level-based turn taking, plays the agent's streamed MP3, and shows the transcript, the quote and every tool call. Typed replies and speechSynthesis are fallbacks." },
  { id: "voice", x: 300, y: 40, w: 220, label: "Voice loop", sub: "Deepgram · Groq · Fish Audio", body: "Deepgram Nova-3 turns each turn into text (keyterms for the menu words; Groq Whisper is the backup). A Groq model with tool calling (gpt-oss-20b, rotating to gpt-oss-120b and qwen when a free-tier minute budget runs out, then Kimi K3.1 on Amazon Bedrock) decides the reply. Fish Audio's s2.1 model speaks it, streamed to the browser." },
  { id: "bridge", x: 300, y: 170, w: 220, label: "agent-bridge", sub: "NestJS · MCP client", body: "The only path from the voice agent's model to the POS API. It removes phone, customer_id and session_id from the tool schemas the model sees and injects them from the verified session. It refuses place_order unless the quote is the newest, was read back in the turn just before, and the caller's next words were a clear yes." },
  { id: "mcp", x: 580, y: 170, w: 210, label: "same-again-mcp", sub: "MCP server · 5 tools", body: "find_customer, get_last_orders, get_menu, quote_order and place_order, with zod schemas. Served over Streamable HTTP at /mcp and stdio for any MCP client; the bridge runs it in-process." },
  { id: "api", x: 580, y: 300, w: 210, label: "Foodics API v5", sub: "FOODICS_BASE_URL", body: "In this demo, a NestJS + Postgres mock shaped like the documented endpoints: /whoami, /settings, /branches, /products, /customers, /orders, /orders_calculator. FOODICS_BASE_URL is designed to point at the Foodics sandbox; that is not yet tested (it needs extra includes, OAuth and real branch ids)." },
  { id: "cashier", x: 40, y: 300, w: 200, label: "Cashier screen", sub: "polls GET /orders", body: "The branch's view. New pending orders drop onto the rail within two seconds, with items, modifiers, the VAT-inclusive total and the caller." },
];
const EDGES = [["browser", "voice"], ["voice", "bridge"], ["bridge", "mcp"], ["mcp", "api"], ["api", "cashier"]];

const GUARDS = [
  ["The model never chooses who is calling", "find_customer always uses the session's caller ID; get_last_orders only reads that customer's orders."],
  ["Prices never come from the model", "quote_order fills unit prices from the menu and asks /orders_calculator for the totals."],
  ["Nothing changes at the last step", "place_order takes only a quote_id; the stored /orders body is what gets posted."],
  ["A yes must come right after the quote", "Newest quote only, read back in the turn just before, and the caller's next words must be a clear yes. Any other turn makes the quote stale; if the answer can't be heard, the total is read back again."],
  ["Retries can't double-order", "The order UUID is fixed per call, even when the cart is quoted again. A retry hits Foodics' 422 “Duplicate ID.” and returns the existing order."],
  ["Blacklisted callers can't order", "The bridge refuses to price an order for a blacklisted customer; staff call them back. This and looking the caller up by phone first are test cases in Foodics' Call Center guide."],
  ["Closed branches and missing items", "This demo's own checks: branches that don't receive online orders are refused with an alternative, and inactive items are explained. New callers are not saved as customers yet."],
];

const DOCS = [
  ["Call Center Integration", "https://developers.foodics.com/guides/call_center_integration"],
  ["Making Orders (orders_calculator, Duplicate ID, statuses)", "https://developers.foodics.com/guides/making-orders"],
  ["Order Calculation Formulas", "https://developers.foodics.com/guides/order-calculation-formulas"],
];

type Tool = { name: string; description: string; inputSchema: { properties?: Record<string, { type?: string; description?: string }>; required?: string[] } };

export default function How() {
  const [active, setActive] = useState("bridge");
  const [tools, setTools] = useState<Tool[] | null>(null);
  const [toolErr, setToolErr] = useState(false);
  const node = NODES.find((n) => n.id === active)!;
  const c = (id: string) => { const n = NODES.find((x) => x.id === id)!; return { x: n.x + n.w / 2, y: n.y + 32 }; };

  useEffect(() => {
    fetch("/api/mcp", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) })
      .then((r) => r.json()).then((d) => setTools(d.result.tools)).catch(() => setToolErr(true));
  }, []);

  return (
    <main className="pt-32">
      <section className="mx-auto max-w-[1200px] px-6">
        <span className="eyebrow-dot text-[var(--color-saffron)]">architecture</span>
        <PrintHeadline lines={["One path from voice", "to the POS."]} className="mt-3 font-[family-name:var(--font-display)] text-5xl leading-[1.02] md:text-7xl" />
        <p className="mt-5 max-w-2xl text-lg text-[rgba(255,227,234,0.75)]">Tap a part to read what it does. The model talks; the bridge decides what it is allowed to do.</p>

        <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="panel overflow-x-auto p-4">
            <svg viewBox="0 0 830 380" className="min-w-[680px]" role="img" aria-label="Architecture diagram">
              <defs>
                <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#ffb21a" /></marker>
              </defs>
              {EDGES.map(([a, b]) => {
                const p = c(a), q = c(b);
                return <path key={a + b} d={`M${p.x} ${p.y} L${q.x} ${q.y}`} stroke="#ffb21a" strokeWidth="2" strokeDasharray="6 6" markerEnd="url(#arr)" className="animate-[dash_1.2s_linear_infinite]" fill="none" />;
              })}
              {NODES.map((n) => (
                <g key={n.id} onClick={() => setActive(n.id)} className="cursor-pointer" role="button" aria-label={n.label} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setActive(n.id)}>
                  <rect x={n.x} y={n.y} width={n.w} height={64} rx={4} fill={active === n.id ? "#fdfcf8" : "#2a0612"} stroke={active === n.id ? "#ffb21a" : "rgba(255,227,234,.25)"} strokeWidth="1.5" />
                  <text x={n.x + 14} y={n.y + 27} fontFamily="var(--font-ticket)" fontWeight="700" fontSize="15" fill={active === n.id ? "#16080d" : "#ffe3ea"}>{n.label}</text>
                  <text x={n.x + 14} y={n.y + 48} fontFamily="var(--font-ticket)" fontSize="11.5" fill={active === n.id ? "rgba(22,8,13,.65)" : "rgba(255,227,234,.6)"}>{n.sub}</text>
                </g>
              ))}
            </svg>
          </div>
          <div key={node.id} className="ticket ticket-torn animate-[ticket-in_.4s_ease-out] px-6 pt-5">
            <div className="text-xs opacity-60">{node.sub}</div>
            <h2 className="mt-1 font-[family-name:var(--font-display)] text-3xl text-[var(--color-ink)]">{node.label}</h2>
            <div className="ticket-rule my-3" />
            <p className="font-[family-name:var(--font-sans)] leading-relaxed text-[rgba(22,8,13,0.8)]">{node.body}</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-6 py-24">
        <span className="eyebrow-dot text-[var(--color-saffron)]">asked live, just now</span>
        <h2 className="mt-3 font-[family-name:var(--font-display)] text-4xl md:text-5xl">The MCP server&apos;s own tool list</h2>
        <p className="mt-3 max-w-2xl text-[rgba(255,227,234,0.75)]">This page sent <code className="font-[family-name:var(--font-ticket)] text-[var(--color-saffron)]">tools/list</code> to <code className="font-[family-name:var(--font-ticket)]">/api/mcp</code> when it loaded. Point Claude Desktop or any MCP client at the same URL. The raw MCP endpoint is open because the data is fake; the caller and yes checks live in the bridge, which the voice agent goes through.</p>
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {!tools && !toolErr && <p className="text-[rgba(255,227,234,0.6)]">asking the server…</p>}
          {toolErr && <p className="text-[var(--color-chilli)]">The MCP endpoint didn&apos;t answer. Try reloading.</p>}
          {tools?.map((t) => (
            <div key={t.name} className="panel p-5">
              <div className="font-[family-name:var(--font-ticket)] text-lg text-[var(--color-saffron)]">{t.name}()</div>
              <p className="mt-2 text-sm leading-relaxed text-[rgba(255,227,234,0.78)]">{t.description}</p>
              <ul className="mt-3 space-y-1 font-[family-name:var(--font-ticket)] text-xs text-[rgba(255,227,234,0.6)]">
                {Object.entries(t.inputSchema.properties ?? {}).map(([k, v]) => (
                  <li key={k}>{k}{t.inputSchema.required?.includes(k) ? "" : "?"}: {v.type ?? "object"}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-6 pb-24">
        <span className="eyebrow-dot text-[var(--color-saffron)]">guardrails</span>
        <h2 className="mt-3 font-[family-name:var(--font-display)] text-4xl md:text-5xl">What the model can&apos;t do</h2>
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {GUARDS.map(([t, b]) => (
            <div key={t} className="panel p-5"><h3 className="font-[family-name:var(--font-display)] text-xl">{t}</h3><p className="mt-2 text-sm leading-relaxed text-[rgba(255,227,234,0.75)]">{b}</p></div>
          ))}
        </div>
        <div className="mt-14 grid grid-cols-1 gap-8 md:grid-cols-2">
          <div>
            <h3 className="font-[family-name:var(--font-display)] text-2xl">Public docs it follows</h3>
            <ul className="mt-3 space-y-2">{DOCS.map(([t, u]) => <li key={u}><a className="underline decoration-[var(--color-saffron)] underline-offset-4 hover:text-white" href={u} target="_blank" rel="noreferrer">{t}</a></li>)}</ul>
          </div>
          <div>
            <h3 className="font-[family-name:var(--font-display)] text-2xl">Use the MCP server yourself</h3>
            <pre className="ticket mt-3 overflow-x-auto p-4 text-xs">{`{ "mcpServers": { "same-again": {
  "command": "npx", "args": ["tsx", "src/mcp/stdio.ts"],
  "cwd": "same-again/apps/api",
  "env": { "FOODICS_BASE_URL": "http://localhost:8791/v5",
           "FOODICS_TOKEN": "demo-token-not-a-real-foodics-token" } } } }`}</pre>
            <p className="mt-2 text-xs text-[rgba(255,227,234,0.55)]">This runs against the local mock. It is designed to point at the Foodics sandbox, but not yet tested against it. Source: <a className="underline" href={SITE.repo} target="_blank" rel="noreferrer">{SITE.repo.replace("https://", "")}</a></p>
          </div>
        </div>
      </section>
      <Footer />
    </main>
  );
}
