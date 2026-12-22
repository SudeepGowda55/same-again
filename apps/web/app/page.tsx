import { Footer } from "@/components/Footer";
import { PrintHeadline } from "@/components/PrintHeadline";
import { ReceiptScrub } from "@/components/ReceiptScrub";
import { StoryScroll } from "@/components/StoryScroll";
import { TLink } from "@/components/TLink";

const REAL = [
  ["Speech in, speech out", "Deepgram Nova-3 turns the caller's audio into text (Groq Whisper as backup); Fish Audio speaks the reply. Every call on this site is live."],
  ["A real MCP server", "same-again-mcp exposes five tools over Streamable HTTP and stdio. The voice agent uses the same server in-process."],
  ["Guardrails in code", "Caller identity is injected, quotes lock items and prices, and a place needs a clear yes in the very next turn."],
  ["Foodics' own rules", "UUIDv4 order ids, the 422 “Duplicate ID.” error, tax-inclusive calculator totals and the Call Center lookup order."],
];

export default function Home() {
  return (
    <main>
      <StoryScroll />
      <ReceiptScrub />
      <section className="mx-auto max-w-[1200px] px-6 pb-28">
        <span className="eyebrow-dot text-[var(--color-saffron)]">what runs for real</span>
        <PrintHeadline as="h2" lines={["Fake restaurant.", "Real agent."]} className="mt-4 font-[family-name:var(--font-display)] text-5xl leading-[1.02] md:text-7xl" />
        <div className="mt-12 grid gap-4 md:grid-cols-2">
          {REAL.map(([t, b]) => (
            <div key={t} className="panel p-6 transition hover:border-[rgba(255,178,26,0.5)]">
              <h3 className="font-[family-name:var(--font-display)] text-2xl">{t}</h3>
              <p className="mt-2 leading-relaxed text-[rgba(255,227,234,0.75)]">{b}</p>
            </div>
          ))}
        </div>
        <div className="mt-14 flex flex-wrap gap-3">
          <TLink href="/call" className="btn btn-saffron">Call the demo restaurant →</TLink>
          <TLink href="/how" className="btn btn-ghost">How it works</TLink>
        </div>
      </section>
      <Footer />
    </main>
  );
}
