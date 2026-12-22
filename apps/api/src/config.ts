export const config = {
  port: Number(process.env.PORT ?? 8791),
  foodicsBaseUrl: (process.env.FOODICS_BASE_URL ?? "http://localhost:8791/v5").replace(/\/$/, ""),
  foodicsToken: process.env.FOODICS_TOKEN ?? "demo-token-not-a-real-foodics-token",
  groqKey: process.env.GROQ_API_KEY ?? "",
  fishKey: process.env.FISH_API_KEY ?? "",
  agentModel: process.env.AGENT_MODEL ?? "openai/gpt-oss-20b",
  fallbackModel: process.env.AGENT_FALLBACK_MODEL ?? "openai/gpt-oss-120b",
  fishVoice: process.env.FISH_VOICE_ID ?? "933563129e564b19a115bedd57b7406a",
  quoteTtlMs: 5 * 60_000,
  maxTurnsPerCall: Number(process.env.MAX_TURNS_PER_CALL ?? 40),
  maxCallsPerDay: Number(process.env.MAX_CALLS_PER_DAY ?? 200),
  maxCallsPerHourPerIp: Number(process.env.MAX_CALLS_PER_HOUR ?? 30),
};
