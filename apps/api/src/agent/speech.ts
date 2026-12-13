import { config } from "../config";

// Words the caller is likely to say, to steer Whisper's spelling.
const VOCAB = "Shawarma, chicken shawarma meal, beef shawarma, falafel wrap, hummus, mutabbal, fattoush, ayran, kunafa, lemon mint, Pepsi, Diet Pepsi, extra garlic, no pickles, spicy, Olaya, Al Malqa, riyals.";

export async function transcribe(audio: Buffer, mime: string) {
  const form = new FormData();
  const ext = mime.includes("mp4") ? "mp4" : mime.includes("ogg") ? "ogg" : mime.includes("wav") ? "wav" : "webm";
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
