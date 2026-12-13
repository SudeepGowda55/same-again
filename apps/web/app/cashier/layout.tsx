import { pageMeta } from "@/lib/site";

export const metadata = pageMeta(
  "Cashier screen",
  "The branch's view: phone orders placed by the agent land on the kitchen rail within two seconds, with items, modifiers, VAT-inclusive total and the caller's name.",
  "/cashier",
);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
