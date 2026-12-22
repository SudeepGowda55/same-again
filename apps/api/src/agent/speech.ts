import { config } from "../config";

// Menu and place words Deepgram should expect (keyterm prompting, Nova-3).
const KEYTERMS = ["shawarma", "falafel", "hummus", "mutabbal", "fattoush", "ayran", "kunafa", "Pepsi", "Olaya", "Al Malqa", "riyals", "extra garlic"];

// Speech to text: Deepgram Nova-3, with one retry if it errors or times out.
export async function transcribe(audio: Buffer, mime: string) {
  try {
    return await deepgram(audio, mime);
  } catch (e) {
    console.error("deepgram failed, trying once more:", (e as Error).message);
    return deepgram(audio, mime);
  }
}

async function deepgram(audio: Buffer, mime: string) {
  const q = new URLSearchParams({ model: "nova-3", language: "en", smart_format: "true", punctuate: "true" });
  for (const k of KEYTERMS) q.append("keyterm", k);
  const res = await fetch(`https://api.deepgram.com/v1/listen?${q}`, {
    method: "POST",
    headers: { Authorization: `Token ${process.env.DEEPGRAM_API_KEY}`, "Content-Type": mime || "audio/webm" },
    body: new Uint8Array(audio),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`deepgram ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const d = (await res.json()) as { results?: { channels?: { alternatives?: { transcript?: string }[] }[] } };
  return (d.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "").trim();
}

// Fish Audio TTS, streamed. The free s2.1-pro-free model with a stock voice.
export function speak(text: string) {
  return fetch("https://api.fish.audio/v1/tts", {
    method: "POST",
    headers: { Authorization: `Bearer ${config.fishKey}`, "Content-Type": "application/json", model: "s2.1-pro-free" },
    body: JSON.stringify({ text, reference_id: config.fishVoice, format: "mp3", mp3_bitrate: 64, latency: "balanced" }),
  });
}
