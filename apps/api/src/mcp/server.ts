// same-again-mcp: an MCP server with five tools over the Foodics API v5 for a
// phone-ordering agent. It can run over stdio (src/mcp/stdio.ts), over
// Streamable HTTP (/mcp) or in-process for the agent bridge.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { FoodicsClient, FoodicsError } from "./foodics-client";

export type QuoteRecord = {
  id: string; sessionId: string; branchId: string; orderId: string;
  request: Record<string, unknown>; summary: unknown; total: number; expiresAt: Date; placedAt: Date | null;
};

export interface QuoteStore {
  create(q: Omit<QuoteRecord, "placedAt">): Promise<void>;
  get(id: string): Promise<QuoteRecord | null>;
  markPlaced(id: string): Promise<void>;
}

const QUOTE_TTL_MS = 5 * 60_000;

const ok = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data) }], structuredContent: data as Record<string, unknown> });
const fail = (code: string, message: string, extra: Record<string, unknown> = {}) => ({
  isError: true,
  content: [{ type: "text" as const, text: JSON.stringify({ error: code, message, ...extra }) }],
});

type ApiProduct = {
  id: string; name: string; price: number; is_active: boolean; category: { name: string };
  modifiers: { name: string; options: { id: string; name: string; price: number }[] }[];
};
type ApiBranch = { id: string; name: string; receives_online_orders: boolean };

const itemSchema = z.object({
  product_id: z.string().describe("product_id from get_menu"),
  quantity: z.number().int().min(1).max(20),
  options: z.array(z.object({
    modifier_option_id: z.string().describe("modifier_option_id from get_menu"),
    quantity: z.number().int().min(1).max(20).describe("usually the same as the product quantity"),
  })).default([]),
});

export function createFoodicsMcpServer(api: FoodicsClient, quotes: QuoteStore) {
  const server = new McpServer({ name: "same-again-mcp", version: "0.1.0" });

  const menu = async () => api.get<ApiProduct[]>("/products?include=modifiers&per_page=200");
  const branches = async () => api.get<ApiBranch[]>("/branches");

  server.registerTool("find_customer", {
    title: "Find customer by phone",
    description: "Look up a customer by phone number (GET /customers?filter[phone]=). Returns the customer or NOT_FOUND.",
    inputSchema: { phone: z.string().min(6) },
  }, async ({ phone }) => {
    const found = await api.get<any[]>(`/customers?filter[phone]=${encodeURIComponent(phone)}`);
    const c = found[0];
    return ok(c ? { status: "FOUND", customer: { id: c.id, name: c.name, phone: c.phone, dial_code: c.dial_code, is_blacklisted: c.is_blacklisted } } : { status: "NOT_FOUND" });
  });

  server.registerTool("get_last_orders", {
    title: "Recent orders",
    description: "A compact summary of a customer's most recent orders, newest first (GET /orders?filter[customer_id]=).",
    inputSchema: { customer_id: z.string().min(1), limit: z.number().int().min(1).max(10).default(3) },
  }, async ({ customer_id, limit }) => {
    const orders = await api.get<any[]>(`/orders?filter[customer_id]=${encodeURIComponent(customer_id)}&include=branch&per_page=${limit}`);
    return ok({
      orders: orders.map((o) => ({
        order_id: o.id, reference: o.reference, created_at: o.created_at, branch: o.branch?.name, branch_id: o.branch?.id, total: o.total_price,
        items: o.products.map((p: any) => ({
          product_id: p.product.id, name: p.product.name, quantity: p.quantity,
          options: p.options.map((x: any) => ({ modifier_option_id: x.modifier_option.id, name: x.modifier_option.name, quantity: x.quantity })),
        })),
      })),
    });
  });

  server.registerTool("get_menu", {
    title: "Menu for a branch",
    description: "Active products with their modifier options and tax-inclusive prices in SAR, plus items that are unavailable right now.",
    inputSchema: { branch_id: z.string() },
  }, async ({ branch_id }) => {
    const [all, bs] = await Promise.all([menu(), branches()]);
    const branch = bs.find((b) => b.id === branch_id);
    if (!branch) return fail("UNKNOWN_BRANCH", "No branch with that id.", { branches: bs.map((b) => ({ branch_id: b.id, name: b.name, receives_online_orders: b.receives_online_orders })) });
    return ok({
      branch: { branch_id: branch.id, name: branch.name, receives_online_orders: branch.receives_online_orders },
      currency: "SAR", prices_include_vat: true,
      products: all.filter((p) => p.is_active).map((p) => ({
        product_id: p.id, name: p.name, price: p.price, category: p.category.name,
        options: p.modifiers.flatMap((m) => m.options.map((o) => ({ modifier_option_id: o.id, name: o.name, price: o.price, group: m.name }))),
      })),
      unavailable: all.filter((p) => !p.is_active).map((p) => p.name),
    });
  });

  server.registerTool("quote_order", {
    title: "Price an order",
    description: "Prices a cart with POST /orders_calculator (15% VAT included) and stores the exact order body. Returns a quote_id valid for 5 minutes. Read the total back to the caller before placing.",
    inputSchema: {
      branch_id: z.string(),
      items: z.array(itemSchema).min(1).max(15),
      kitchen_notes: z.string().max(200).optional(),
      customer_id: z.string().optional(),
      session_id: z.string().default("mcp"),
      previous_quote_id: z.string().optional().describe("the quote this one replaces; refused if that one was already placed"),
    },
  }, async ({ branch_id, items, kitchen_notes, customer_id, session_id, previous_quote_id }) => {
    // The reply to an earlier place_order can be lost after the order was
    // created, so ask Foodics about that order before pricing another one.
    const prev = previous_quote_id ? await quotes.get(previous_quote_id) : null;
    if (prev) {
      const placed = await api.get<any>(`/orders/${prev.orderId}?include=branch`).catch((e) => (e instanceof FoodicsError && e.status === 404 ? null : undefined));
      if (placed?.id) {
        await quotes.markPlaced(prev.id);
        return fail("ORDER_ALREADY_PLACED", `This call's order is already placed: number ${placed.reference}, total ${placed.total_price}. Tell the caller; a new order needs a new call.`, { order_id: placed.id, reference: placed.reference, branch: placed.branch?.name, total: placed.total_price });
      }
      if (placed !== null) return fail("ORDER_STATUS_UNKNOWN", "Can't check whether this call's earlier order went through, so a new one can't be priced yet. Tell the caller you are still checking and ask them to hold on.");
    }
    const [all, bs] = await Promise.all([menu(), branches()]);
    const branch = bs.find((b) => b.id === branch_id);
    if (!branch) return fail("UNKNOWN_BRANCH", "No branch with that id.");
    if (!branch.receives_online_orders) {
      return fail("BRANCH_NOT_ACCEPTING_ORDERS", `${branch.name} does not take phone or online orders.`, {
        branches_that_do: bs.filter((b) => b.receives_online_orders).map((b) => ({ branch_id: b.id, name: b.name })),
      });
    }
    const lines = [];
    for (const item of items) {
      const p = all.find((x) => x.id === item.product_id);
      if (!p) return fail("UNKNOWN_ITEM", `No product with id ${item.product_id}. Call get_menu and use its product_id values.`);
      if (!p.is_active) return fail("ITEM_UNAVAILABLE", `${p.name} is not available right now.`);
      const opts = p.modifiers.flatMap((m) => m.options);
      const options = [];
      for (const o of item.options) {
        const opt = opts.find((x) => x.id === o.modifier_option_id);
        if (!opt) return fail("OPTION_NOT_ALLOWED", `That option can't be added to ${p.name}.`, { allowed: opts.map((x) => ({ modifier_option_id: x.id, name: x.name })) });
        options.push({ modifier_option_id: opt.id, quantity: o.quantity, unit_price: opt.price, name: opt.name });
      }
      lines.push({ product_id: p.id, name: p.name, quantity: item.quantity, unit_price: p.price, options });
    }

    const orderId = randomUUID();
    const products = lines.map(({ name, options, ...l }) => ({ ...l, options: options.map(({ name: _n, ...o }) => o) }));
    const priced = await api.post<any>("/orders_calculator", { id: orderId, type: 2, branch_id, products });
    const summary = {
      branch: branch.name,
      lines: lines.map((l, i) => ({ name: l.name, quantity: l.quantity, options: l.options.map((o) => o.name), line_total: priced.products[i].total_price })),
      vat_included: priced.products.reduce((s: number, p: any) => s + p.taxes[0].amount, 0).toFixed(2),
      total: priced.total_price,
      currency: "SAR",
    };
    const id = `q_${randomUUID().slice(0, 8)}`;
    const expiresAt = new Date(Date.now() + QUOTE_TTL_MS);
    await quotes.create({
      id, sessionId: session_id, branchId: branch_id, orderId, summary, total: priced.total_price, expiresAt,
      request: { id: orderId, type: 2, branch_id, ...(customer_id && { customer_id }), ...(kitchen_notes && { kitchen_notes }), products },
    });
    return ok({ quote_id: id, ...summary, expires_at: expiresAt.toISOString() });
  });

  server.registerTool("place_order", {
    title: "Place the quoted order",
    description: "Creates the order from a stored quote (POST /orders). Only call after reading the total back and the caller clearly saying yes. Items and prices come from the quote and cannot be changed here.",
    inputSchema: { quote_id: z.string(), caller_confirmed: z.literal(true) },
  }, async ({ quote_id }) => {
    const q = await quotes.get(quote_id);
    if (!q) return fail("QUOTE_NOT_FOUND", "No such quote. Price the order again with quote_order.");
    if (!q.placedAt && q.expiresAt.getTime() < Date.now()) return fail("QUOTE_EXPIRED", "The quote expired. Price the order again with quote_order and read the total back.");
    let order: any;
    // No reply or a 5xx doesn't say whether the order was created: send it once more.
    for (let attempt = 0; attempt < 2 && !order?.id; attempt++) {
      try {
        order = await api.post("/orders", q.request);
      } catch (e) {
        if (!(e instanceof FoodicsError) || e.status >= 500) continue;
        // Foodics rejects a reused order UUID with 422 "Duplicate ID.", so a
        // retry of the same quote can never create a second order.
        if (e.status === 422 && e.body.errors?.id?.includes("Duplicate ID.")) {
          order = await api.get(`/orders/${q.orderId}?include=branch`).catch(() => null);
          if (!order?.id) break;
          await quotes.markPlaced(q.id);
          return ok({ status: "ALREADY_PLACED", order_id: order.id, reference: order.reference, branch: order.branch?.name, total: order.total_price });
        }
        // Only a first-try rejection proves nothing was created.
        if (attempt === 0) return fail("FOODICS_REJECTED", e.message, { errors: e.body.errors });
      }
    }
    if (!order?.id) return fail("ORDER_STATUS_UNKNOWN", "The order may or may not have reached the branch. Don't say it failed or went through: tell the caller you are checking it. After they answer, call quote_order with the same items; it finds the order if it was placed.");
    await quotes.markPlaced(q.id);
    return ok({ status: "PLACED", order_id: order.id, reference: order.reference, branch: order.branch?.name, total: order.total_price, order_status: "Pending" });
  });

  return server;
}
