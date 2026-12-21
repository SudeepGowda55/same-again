import { config } from "../config";

// Words the caller is likely to say, to steer Whisper's spelling.
const VOCAB = "Shawarma, chicken shawarma meal, beef shawarma, falafel wrap, hummus, mutabbal, fattoush, ayran, kunafa, lemon mint, Pepsi, Diet Pepsi, extra garlic, no pickles, spicy, Olaya, Al Malqa, riyals.";

// Menu and place words Deepgram should expect (keyterm prompting, Nova-3).
const KEYTERMS = ["shawarma", "falafel", "hummus", "mutabbal", "fattoush", "ayran", "kunafa", "Pepsi", "Olaya", "Al Malqa", "riyals", "extra garlic"];

// Speech to text: Deepgram Nova-3 first, Groq Whisper only if Deepgram fails.
export async function transcribe(audio: Buffer, mime: string) {
  if (process.env.DEEPGRAM_API_KEY) {
    try {
      return await deepgram(audio, mime);
    } catch (e) {
      console.error("deepgram failed, using whisper:", (e as Error).message);
    }
  }
  return whisper(audio, mime);
}

async function deepgram(audio: Buffer, mime: string) {
  const q = new URLSearchParams({ model: "nova-3", language: "en", smart_format: "true", punctuate: "true" });
  for (const k of KEYTERMS) q.append("keyterm", k);
  const res = await fetch(`https://api.deepgram.com/v1/listen?${q}`, {
    method: "POST",
    headers: { Authorization: `Token ${process.env.DEEPGRAM_API_KEY}`, "Content-Type": mime || "audio/webm" },
    body: new Uint8Array(audio),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`deepgram ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const d = (await res.json()) as { results?: { channels?: { alternatives?: { transcript?: string }[] }[] } };
  return (d.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "").trim();
}

async function whisper(audio: Buffer, mime: string) {
  const form = new FormData();
  const ext = mime.includes("mp4") ? "mp4" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : mime.includes("mpeg") ? "mp3" : "webm";
  form.append("file", new Blob([new Uint8Array(audio)], { type: mime }), `turn.${ext}`);
  form.append("model", "whisper-large-v3-turbo");
  form.append("language", "en");
  form.append("prompt", VOCAB);
  form.append("temperature", "0");
  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${config.groqKey}` }, body: form });
  if (!res.ok) throw new Error(`transcription ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (((await res.json()) as { text: string }).text).trim();
}

// Fish Audio TTS, streamed. The free s2.1-pro-free model with a stock voice.
export function speak(text: string) {
  return fetch("https://api.fish.audio/v1/tts", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.fishKey}`, "Content-Type": "application/json", model: "s2.1-pro-free" },
    body: JSON.stringify({ text, reference_id: config.fishVoice, format: "mp3", mp3_bitrate: 64, latency: "balanced" }),
  });
}
