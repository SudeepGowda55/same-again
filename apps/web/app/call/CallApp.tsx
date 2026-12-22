"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { FAKE_CALLERS } from "@/lib/site";
import { PrintHeadline } from "@/components/PrintHeadline";
import { TLink } from "@/components/TLink";

type ToolEvent = { tool: string; args: Record<string, unknown>; injected: string[]; ok: boolean; result: any; ms: number };
type Line = { who: "agent" | "caller" | "system"; text: string };
type Mode = "idle" | "connecting" | "agent" | "listening" | "hearing" | "thinking" | "ended";
type Quote = { quote_id: string; branch: string; lines: { name: string; quantity: number; options: string[]; line_total: number }[]; vat_included: string; total: number };

const STATUS: Record<Mode, string> = {
  idle: "Line idle", connecting: "Looking up the caller…", agent: "Agent speaking", listening: "Your turn: speak", hearing: "Hearing you…", thinking: "Agent thinking…", ended: "Call ended",
};

export function CallApp() {
  const [phone, setPhone] = useState(FAKE_CALLERS[0].phone);
  const [mode, setMode] = useState<Mode>("idle");
  const [lines, setLines] = useState<Line[]>([]);
  const [events, setEvents] = useState<ToolEvent[]>([]);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [order, setOrder] = useState<{ reference: string; total: number; branch: string } | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [handsFree, setHandsFree] = useState(true);
  const session = useRef<string | null>(null);
  const modeRef = useRef<Mode>("idle");
  const mic = useRef<{ stream: MediaStream; ctx: AudioContext; analyser: AnalyserNode } | null>(null);
  const level = useRef(0);
  const agentLevel = useRef(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const discard = useRef(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const log = useRef<HTMLDivElement>(null);

  const set = (m: Mode) => { modeRef.current = m; setMode(m); (window as any).__callMode = m; };

  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" }); }, [lines]);

  const absorb = useCallback((evs: ToolEvent[]) => {
    setEvents((e) => [...e, ...evs]);
    for (const ev of evs) {
      if (ev.tool === "quote_order" && ev.ok) setQuote(ev.result);
      if (ev.tool === "place_order" && ev.ok) setOrder({ reference: ev.result.reference, total: ev.result.total, branch: ev.result.branch });
    }
  }, []);

  const speak = useCallback(async (reply: string, url: string | null, ended: boolean) => {
    if (recorder.current?.state === "recording") { discard.current = true; recorder.current.stop(); }
    set("agent");
    setLines((l) => [...l, { who: "agent", text: reply }]);
    const done = () => { agentLevel.current = 0; set(ended ? "ended" : "listening"); };
    const fallback = () => {
      if (!("speechSynthesis" in window)) return done();
      const u = new SpeechSynthesisUtterance(reply);
      u.lang = "en-US"; u.rate = 1.03;
      u.onend = done; u.onerror = done;
      speechSynthesis.speak(u);
    };
    if (!url) return fallback();
    const audio = new Audio(`/api${url}`);
    (window as any).__agentAudio = audio;
    let pulse = 0;
    const tick = () => { if (!audio.paused) { agentLevel.current = 0.35 + 0.65 * Math.abs(Math.sin(performance.now() / 90)) * Math.random(); pulse = requestAnimationFrame(tick); } };
    audio.onplay = tick;
    audio.onended = () => { cancelAnimationFrame(pulse); done(); };
    audio.onerror = () => { cancelAnimationFrame(pulse); fallback(); };
    try { await audio.play(); } catch { fallback(); }
  }, []);

  const send = useCallback(async (payload: { audio?: Blob; text?: string }) => {
    if (!session.current) return;
    set("thinking");
    setError(null);
    try {
      let res: Response;
      if (payload.audio) {
        const fd = new FormData();
        fd.append("session_id", session.current);
        fd.append("audio", payload.audio, "turn.webm");
        res = await fetch("/api/voice/turn", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/voice/turn", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session_id: session.current, text: payload.text }) });
      }
      const d = await res.json();
      if (!res.ok) throw new Error(d.message ?? "The line dropped.");
      if (!d.transcript) { set("listening"); return; }
      setLines((l) => [...l, { who: "caller", text: d.transcript }]);
      absorb(d.events);
      await speak(d.reply, d.audio_url, d.ended);
    } catch (e) {
      setError((e as Error).message);
      set("listening");
    }
  }, [absorb, speak]);

  // Hands-free turn taking: start recording when the caller's level rises,
  // stop after ~0.9 s of silence. The mic is ignored while the agent talks.
  useEffect(() => {
    let raf = 0, loudSince = 0, quietSince = 0;
    const buf = new Uint8Array(1024);
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const m = mic.current;
      if (!m) return;
      m.analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += ((v - 128) / 128) ** 2;
      const rms = Math.sqrt(sum / buf.length);
      level.current = Math.min(1, rms * 6);
      const now = performance.now();
      const st = modeRef.current;
      if (!handsFree) return;
      if (st === "listening") {
        // Record from the moment it's the caller's turn so the first word
        // isn't clipped; only keep it once speech actually starts.
        if (!recorder.current) startRec();
        else if (now - (recorder.current as any).__t > 15000) { discard.current = true; stopRec(); }
        if (rms > 0.035) { loudSince ||= now; if (now - loudSince > 140) set("hearing"); } else loudSince = 0;
      } else if (st === "hearing") {
        if (rms < 0.022) { quietSince ||= now; if (now - quietSince > 900) stopRec(); } else quietSince = 0;
        if (recorder.current && now - (recorder.current as any).__t > 14000) stopRec();
      } else { loudSince = 0; quietSince = 0; }
    };
    loop();
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handsFree]);

  const startRec = () => {
    const m = mic.current;
    if (!m || recorder.current) return;
    const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    const r = new MediaRecorder(m.stream, type ? { mimeType: type } : undefined);
    (r as any).__t = performance.now();
    chunks.current = [];
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    r.onstop = () => {
      recorder.current = null;
      const blob = new Blob(chunks.current, { type: r.mimeType });
      const drop = discard.current || modeRef.current !== "hearing";
      discard.current = false;
      if (!drop && blob.size > 2500) void send({ audio: blob }); else if (modeRef.current === "hearing") set("listening");
    };
    r.start();
    recorder.current = r;
  };
  const stopRec = () => { if (recorder.current?.state === "recording") recorder.current.stop(); };

  const start = async () => {
    setError(null); setLines([]); setEvents([]); setQuote(null); setOrder(null);
    try {
      if (!mic.current) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        const ctx = new AudioContext();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        ctx.createMediaStreamSource(stream).connect(analyser);
        mic.current = { stream, ctx, analyser };
      }
    } catch {
      setHandsFree(false);
      setError("No microphone, so the call uses typed replies. Allow the mic and start again to talk.");
    }
    set("connecting");
    setLines([{ who: "system", text: `Incoming call · caller ID ${phone}` }]);
    try {
      const res = await fetch("/api/voice/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message ?? "Couldn't connect.");
      session.current = d.session_id;
      absorb(d.events);
      await speak(d.reply, d.audio_url, d.ended);
    } catch (e) {
      setError((e as Error).message);
      set("idle");
    }
  };

  const hangUp = () => {
    stopRec();
    (window as any).__agentAudio?.pause();
    speechSynthesis?.cancel();
    session.current = null;
    set("ended");
  };

  // Line meter: the caller's mic level in mint, the agent's voice in saffron.
  useEffect(() => {
    const c = canvas.current!;
    const g = c.getContext("2d")!;
    let raf = 0;
    const hist: { a: number; b: number }[] = Array.from({ length: 90 }, () => ({ a: 0, b: 0 }));
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const w = (c.width = c.clientWidth * devicePixelRatio), h = (c.height = c.clientHeight * devicePixelRatio);
      hist.push({ a: modeRef.current === "hearing" || modeRef.current === "listening" ? level.current : 0, b: agentLevel.current });
      hist.shift();
      g.clearRect(0, 0, w, h);
      const bw = w / hist.length;
      hist.forEach((v, i) => {
        const x = i * bw;
        const ha = Math.max(2, v.a * h * 0.9), hb = Math.max(2, v.b * h * 0.9);
        g.fillStyle = "rgba(62,230,168,.9)"; g.fillRect(x, h / 2 - ha / 2, bw * 0.55, ha);
        g.fillStyle = "rgba(255,178,26,.95)"; g.fillRect(x + bw * 0.1, h / 2 - hb / 2, bw * 0.55, hb);
      });
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);

  const live = mode !== "idle" && mode !== "ended";

  return (
    <main className="mx-auto max-w-[1400px] px-5 pb-24 pt-32 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <span className="eyebrow-dot text-[var(--color-saffron)]">live demo · fake restaurant</span>
          <PrintHeadline lines={["Call Demo Shawarma House."]} className="mt-3 font-[family-name:var(--font-display)] text-4xl leading-tight md:text-6xl" />
          <p className="mt-3 max-w-2xl text-[rgba(255,227,234,0.75)]">Pick a fake caller ID, start the call and talk. The agent hears you through Deepgram, answers in a Fish Audio voice and orders through the Foodics-shaped mock. Headphones help.</p>
        </div>
        <TLink href="/cashier" className="btn btn-ghost">Open the Olaya cashier screen ↗</TLink>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-[340px_1fr_360px]">
        {/* caller ID */}
        <section className="panel p-5" aria-label="Caller ID">
          <h2 className="font-[family-name:var(--font-ticket)] text-xs tracking-wide text-[rgba(255,227,234,0.6)]">CALLER ID</h2>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} disabled={live} aria-label="Caller phone number"
            className="mt-2 w-full rounded-md border border-[rgba(255,227,234,0.2)] bg-[var(--color-pom-ink)] px-3 py-3 font-[family-name:var(--font-ticket)] text-xl tracking-wide outline-none focus:border-[var(--color-saffron)]" />
          <div className="mt-4 space-y-2">
            {FAKE_CALLERS.map((c) => (
              <button key={c.phone} disabled={live} onClick={() => setPhone(c.phone)}
                className={`w-full rounded-md border px-3 py-2.5 text-left transition ${phone === c.phone ? "border-[var(--color-saffron)] bg-[rgba(255,178,26,0.08)]" : "border-[rgba(255,227,234,0.12)] hover:border-[rgba(255,227,234,0.35)]"}`}>
                <div className="text-sm font-medium">{c.name}</div>
                <div className="font-[family-name:var(--font-ticket)] text-xs text-[rgba(255,227,234,0.55)]">{c.phone} · {c.note}</div>
              </button>
            ))}
          </div>
          <div className="mt-5 flex gap-2">
            {!live ? (
              <button onClick={start} className="btn btn-saffron flex-1 justify-center" data-testid="start-call">Start call</button>
            ) : (
              <button onClick={hangUp} className="btn flex-1 justify-center bg-[var(--color-chilli)] text-white">Hang up</button>
            )}
          </div>
          <label className="mt-4 flex items-center gap-2 text-xs text-[rgba(255,227,234,0.65)]">
            <input type="checkbox" checked={handsFree} onChange={(e) => setHandsFree(e.target.checked)} /> Hands-free (talk when it says “your turn”)
          </label>
          <p className="mt-4 text-[11px] leading-relaxed text-[rgba(255,227,234,0.45)]">All callers, numbers and orders are fake. Calls are rate-limited; audio is sent to Deepgram (Groq as backup) for transcription and is not stored; the text transcript and your IP address are kept with the demo call record.</p>
        </section>

        {/* the call */}
        <section className="panel flex min-h-[560px] flex-col p-5" aria-label="Call transcript">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm">
              <span className={`h-2.5 w-2.5 rounded-full ${live ? "animate-[blink_1.2s_infinite] bg-[var(--color-mint)]" : "bg-[rgba(255,227,234,0.3)]"}`} />
              <span data-testid="call-status">{STATUS[mode]}</span>
            </div>
            <span className="font-[family-name:var(--font-ticket)] text-xs text-[rgba(255,227,234,0.5)]">{phone}</span>
          </div>
          <canvas ref={canvas} className="mt-4 h-16 w-full" aria-hidden />
          <div ref={log} data-lenis-prevent className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
            {lines.length === 0 && <p className="text-[rgba(255,227,234,0.5)]">Start the call. The agent speaks first.</p>}
            {lines.map((l, i) => (
              <div key={i} className={`animate-[ticket-in_.35s_ease-out] ${l.who === "caller" ? "ml-auto max-w-[80%] text-right" : "max-w-[85%]"}`}>
                {l.who === "system" ? (
                  <div className="font-[family-name:var(--font-ticket)] text-xs text-[rgba(255,227,234,0.5)]">— {l.text} —</div>
                ) : (
                  <div className={`inline-block rounded-lg px-4 py-2.5 text-[15px] leading-relaxed ${l.who === "agent" ? "bg-[rgba(255,178,26,0.12)] text-[var(--color-blush)]" : "bg-[rgba(62,230,168,0.12)]"}`}>
                    <span className={`mb-0.5 block font-[family-name:var(--font-ticket)] text-[11px] ${l.who === "agent" ? "text-[var(--color-saffron)]" : "text-[var(--color-mint)]"}`}>{l.who === "agent" ? "agent" : "caller"}</span>
                    {l.text}
                  </div>
                )}
              </div>
            ))}
            {mode === "thinking" && <div className="font-[family-name:var(--font-ticket)] text-xs text-[var(--color-saffron)]">agent is checking the POS…</div>}
          </div>
          {error && <p className="mt-3 text-sm text-[var(--color-chilli)]" role="alert">{error}</p>}
          <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim() && session.current && (mode === "listening" || mode === "hearing")) { void send({ text: text.trim() }); setText(""); } }}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder={live ? "…or type what the caller says" : "Start a call first"} disabled={!live} aria-label="Type a reply"
              className="min-w-0 flex-1 rounded-md border border-[rgba(255,227,234,0.2)] bg-[var(--color-pom-ink)] px-3 py-2.5 text-sm outline-none focus:border-[var(--color-saffron)]" />
            {!handsFree && live && mic.current && (
              <button type="button" onPointerDown={() => { startRec(); set("hearing"); }} onPointerUp={stopRec} className="btn btn-paper">Hold to talk</button>
            )}
            <button className="btn btn-ghost" disabled={!live}>Send</button>
          </form>
        </section>

        {/* ticket + tool trace */}
        <section className="space-y-5" aria-label="Order and tool calls">
          <div className={`ticket ticket-torn px-6 pt-5 text-sm transition ${quote ? "opacity-100" : "opacity-75"}`}>
            <div className="text-center font-bold">DEMO SHAWARMA HOUSE (FAKE)</div>
            <div className="text-center text-xs opacity-60">{quote ? `${quote.quote_id} · pickup · ${quote.branch}` : "no quote yet"}</div>
            <div className="ticket-rule my-3" />
            {(quote?.lines ?? []).map((l, i) => (
              <div key={i} className="py-0.5">
                <div className="flex justify-between"><span>{l.quantity}x {l.name}</span><span>{l.line_total.toFixed(2)}</span></div>
                {l.options.length > 0 && <div className="pl-4 text-xs opacity-70">+ {l.options.join(", ")}</div>}
              </div>
            ))}
            {!quote && <div className="py-6 text-center text-xs opacity-60">The quote prints here when the agent prices the cart.</div>}
            <div className="ticket-rule my-3" />
            <div className="flex justify-between text-xs"><span>VAT 15% incl.</span><span>{quote?.vat_included ?? "—"}</span></div>
            <div className="mt-1 flex justify-between text-lg font-bold"><span>TOTAL SAR</span><span>{quote ? quote.total.toFixed(2) : "—"}</span></div>
            {order && (
              <div className="mt-4 text-center">
                <span className="inline-block -rotate-6 border-[3px] border-[#0e9f6e] px-3 py-1 font-bold tracking-widest text-[#0e9f6e]" data-testid="placed-stamp">PLACED #{order.reference}</span>
                <div className="mt-3 text-xs"><TLink href="/cashier" className="underline">See it on the {order.branch} cashier screen →</TLink></div>
              </div>
            )}
          </div>
          <div className="panel p-4">
            <h2 className="font-[family-name:var(--font-ticket)] text-xs tracking-wide text-[rgba(255,227,234,0.6)]">MCP TOOL CALLS</h2>
            <div data-lenis-prevent className="mt-3 max-h-[300px] space-y-2 overflow-y-auto">
              {events.length === 0 && <p className="text-xs text-[rgba(255,227,234,0.45)]">Tool calls appear here as the agent makes them.</p>}
              {events.map((e, i) => (
                <details key={i} className="rounded-md border border-[rgba(255,227,234,0.12)] px-3 py-2 text-xs">
                  <summary className="flex cursor-pointer items-center justify-between gap-2 font-[family-name:var(--font-ticket)]">
                    <span><span className={e.ok ? "text-[var(--color-mint)]" : "text-[var(--color-chilli)]"}>{e.ok ? "●" : "✕"}</span> {e.tool}()</span>
                    <span className="text-[rgba(255,227,234,0.5)]">{e.ms} ms</span>
                  </summary>
                  {e.injected.length > 0 && <div className="mt-1 text-[var(--color-saffron)]">bridge injected: {e.injected.join(", ")}</div>}
                  {!e.ok && <div className="mt-1 text-[var(--color-chilli)]">{e.result?.error}: {e.result?.message}</div>}
                  <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-all text-[10.5px] text-[rgba(255,227,234,0.65)]">{JSON.stringify(e.result, null, 1).slice(0, 1200)}</pre>
                </details>
              ))}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
