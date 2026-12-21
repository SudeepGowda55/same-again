import type { LlmTool } from "./bridge.service";

export type Msg =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[] }
  | { role: "tool"; tool_call_id: string; content: string };

export class LlmError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

type Provider = { name: string; url: string; key: () => string | undefined; model: string; remaining: number; resetAt: number };

const groq = (model: string): Provider => ({ name: "groq", url: "https://api.groq.com/openai/v1/chat/completions", key: () => process.env.GROQ_API_KEY, model, remaining: 8000, resetAt: 0 });

// Groq's free tier allows about 8k tokens per minute per model, and a call
// needs 2-3k. Each model has its own budget, so requests go to whichever
// model has the most tokens left (read from Groq's rate-limit headers).
// OPENAI_API_KEY is only ever set on a local run (the recorded demo); the
// hosted API has no OpenAI key and uses the Groq models below.
const openai: Provider[] = process.env.OPENAI_API_KEY
  ? [{ name: "openai", url: "https://api.openai.com/v1/chat/completions", key: () => process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL ?? "gpt-5.4-mini", remaining: 1e9, resetAt: 0 }]
  : [];
const PROVIDERS: Provider[] = [...openai, ...(process.env.AGENT_MODELS ?? "openai/gpt-oss-20b,openai/gpt-oss-120b,qwen/qwen3.8-27b").split(",").map((m) => groq(m.trim()))];
// When every Groq model is out of budget: Kimi K3.1 on Amazon Bedrock (Sydney,
// OpenAI-compatible, Bedrock API key in AWS_BEARER_TOKEN_BEDROCK).
const BEDROCK: Provider | null = process.env.AWS_BEARER_TOKEN_BEDROCK
  ? { name: "bedrock", url: `${process.env.BEDROCK_URL ?? "https://bedrock-runtime.ap-southeast-2.amazonaws.com/openai/v1"}/chat/completions`, key: () => process.env.AWS_BEARER_TOKEN_BEDROCK, model: process.env.BEDROCK_MODEL ?? "global.moonshotai.kimi-k3.1", remaining: 1e9, resetAt: 0 }
  : null;

const seconds = (v: string | null) => {
  const m = /(?:(\d+)m)?([\d.]+)s/.exec(v ?? "");
  return m ? (Number(m[1] ?? 0) * 60 + Number(m[2])) * 1000 : 60_000;
};

async function once(p: Provider, messages: Msg[], tools: LlmTool[]) {
  const withTools = tools.length ? { tools, tool_choice: "auto" as const } : {};
  const res = await fetch(p.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${p.key()}`, "Content-Type": "application/json" },
    body: JSON.stringify(p.name === "openai"
      ? { model: p.model, messages, ...withTools, max_completion_tokens: 700, reasoning_effort: "none" }
      : p.name === "bedrock"
      ? { model: p.model, messages, ...withTools, max_tokens: 2000, temperature: 0.3 }
      : {
        model: p.model, messages, ...withTools, temperature: 0.3, max_tokens: 700,
        ...(p.model.startsWith("openai/gpt-oss") && { reasoning_effort: "low" }),
        ...(p.model.startsWith("qwen/") && { reasoning_effort: "none" }),
      }),
  });
  const left = res.headers.get("x-ratelimit-remaining-tokens");
  if (left !== null) { p.remaining = Number(left); p.resetAt = Date.now() + seconds(res.headers.get("x-ratelimit-reset-tokens")); }
  if (res.status === 429) { p.remaining = 0; p.resetAt = Date.now() + seconds(res.headers.get("retry-after") ? `${res.headers.get("retry-after")}s` : null); }
  if (!res.ok) throw new LlmError(res.status, `${p.name}/${p.model}: ${(await res.text()).slice(0, 200)}`);
  const json = (await res.json()) as any;
  const msg = json.choices[0].message;
  const content = typeof msg.content === "string" ? msg.content.replace(/<think>[\s\S]*?<\/think>/g, "").trim() : null;
  return { content, tool_calls: msg.tool_calls?.map((t: any) => ({ id: t.id, type: "function" as const, function: { name: t.function.name, arguments: typeof t.function.arguments === "string" ? t.function.arguments : JSON.stringify(t.function.arguments) } })), model: `${p.name}/${p.model}`, usage: json.usage?.total_tokens as number | undefined };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function complete(messages: Msg[], tools: LlmTool[]) {
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const now = Date.now();
    const budget = (p: Provider) => (p.name === "openai" ? 1e9 : p.resetAt < now ? 8000 : p.remaining);
    for (const p of [...[...PROVIDERS].sort((a, b) => budget(b) - budget(a)), ...(BEDROCK ? [BEDROCK] : [])]) {
      try {
        return await once(p, messages, tools);
      } catch (e) {
        last = e;
        if (!(e instanceof LlmError) || ![400, 401, 402, 403, 404, 408, 413, 422, 429, 500, 502, 503].includes(e.status)) throw e;
      }
    }
    // Every model is over its per-minute budget: wait for the soonest reset
    // (if it is a few seconds away) and go round once more.
    if (BEDROCK) break; // Bedrock already had its turn; don't wait on Groq
    const wait = Math.min(...PROVIDERS.map((p) => p.resetAt)) - Date.now();
    if (wait > 9000) break;
    await sleep(Math.max(wait, 500));
  }
  throw last;
}

// Health check: which providers are configured (no secrets), and an optional
// live one-word call to Bedrock for whoever can prove they hold the key.
export function configured() {
  return { speechToText: process.env.DEEPGRAM_API_KEY ? "deepgram nova-3 (groq whisper backup)" : "groq whisper", groq: PROVIDERS.filter((p) => p.name === "groq" && p.key()).map((p) => p.model), openai: openai.length > 0, bedrock: BEDROCK ? BEDROCK.model : null };
}
export async function pingBedrock() {
  if (!BEDROCK) return { ok: false, error: "AWS_BEARER_TOKEN_BEDROCK not set" };
  const t = Date.now();
  try {
    const r = await once(BEDROCK, [{ role: "user", content: "Reply with just: ok" }], []);
    return { ok: true, model: r.model, reply: (r.content ?? "").slice(0, 20), ms: Date.now() - t };
  } catch (e) {
    return { ok: false, error: (e as Error).message.slice(0, 200), ms: Date.now() - t };
  }
}
