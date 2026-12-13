import { NextResponse } from "next/server";

// Server-side read of the mock's /v5/orders for the cashier screen, so the
// browser never handles the API token.
const API = process.env.API_URL ?? "http://localhost:8791";
const TOKEN = process.env.FOODICS_TOKEN ?? "demo-token-not-a-real-foodics-token";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const branch = new URL(req.url).searchParams.get("branch") ?? "9a1f03c2";
  const h = { Authorization: `Bearer ${TOKEN}`, Accept: "application/json" };
  const [orders, branches] = await Promise.all([
    fetch(`${API}/v5/orders?filter[branch_id]=${encodeURIComponent(branch)}&include=customer&per_page=40`, { headers: h, cache: "no-store" }).then((r) => r.json()),
    fetch(`${API}/v5/branches`, { headers: h, cache: "no-store" }).then((r) => r.json()),
  ]);
  return NextResponse.json({ orders: orders.data ?? [], branches: branches.data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
