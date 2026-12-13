import { pageMeta } from "@/lib/site";

export const metadata = pageMeta(
  "Place a call",
  "Call the fake Demo Shawarma House from your browser. The agent recognises the caller, offers their usual, reads back the VAT total and orders only on a clear yes.",
  "/call",
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
