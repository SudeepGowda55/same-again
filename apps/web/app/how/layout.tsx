import { pageMeta } from "@/lib/site";

export const metadata = pageMeta(
  "How it works",
  "Architecture of Same Again: browser voice loop, NestJS agent bridge, the same-again-mcp server with five tools, and a mock shaped like the Foodics API v5, with its guardrails.",
  "/how",
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
