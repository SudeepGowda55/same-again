// agent-bridge: the only path from the voice agent's model to Foodics. It talks
// to same-again-mcp as an MCP client and enforces what the model may not decide:
// who the caller is, which quote is current, and whether the caller said yes.
import { Inject, Injectable } from "@nestjs/common";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallSession } from "@prisma/client";
import { config } from "../config";
import { PrismaService } from "../prisma.service";
import { FoodicsClient } from "../mcp/foodics-client";
import { prismaQuoteStore } from "../mcp/quote-store";
import { createFoodicsMcpServer } from "../mcp/server";

export type ToolEvent = { tool: string; args: Record<string, unknown>; injected: string[]; ok: boolean; result: any; ms: number };

// What the model reads back from a tool. The menu is flattened to short lines
// (option groups listed once) to keep each request small on free-tier limits.
export function forModel(ev: ToolEvent): string {
  if (ev.tool !== "get_menu" || !ev.ok) return JSON.stringify(ev.result);
  const r = ev.result;
  const groups = new Map<string, string>();
  const lines = r.products.map((p: any) => {
    const gs = [...new Set<string>(p.options.map((o: any) => o.group))];
    for (const o of p.options) groups.set(o.group, (groups.get(o.group) ?? "") + `${o.modifier_option_id} ${o.name} +${o.price}; `);
    return `${p.product_id} | ${p.name} | ${p.price}${gs.length ? ` | options: ${gs.join(", ")}` : ""}`;
  });
  return [
    `Menu for branch ${r.branch.name} (${r.branch.branch_id}), receives_online_orders=${r.branch.receives_online_orders}. Prices in SAR, VAT included.`,
    "product_id | name | price | option groups",
    ...lines,
    "Option groups (modifier_option_id name +price):",
    ...[...groups].map(([g, v]) => `${g}: ${v.trim()}`),
    `Unavailable now: ${r.unavailable.join(", ") || "none"}`,
  ].join("\n");
}
export type LlmTool = { type: "function"; function: { name: string; description: string; parameters: Record<string, unknown> } };

// Fields the bridge fills from the verified session. They are removed from the
// schemas the model sees, so it cannot even try to set them.
const INJECTED = ["phone", "customer_id", "session_id", "previous_quote_id"];
const YES = /\b(yes|yeah|yep|yup|sure|ok(ay)?|go ahead|place it|confirm(ed)?|correct|please do|do it|sounds good|perfect|that'?s right|alright)\b|نعم|تمام|اكيد|أكيد|ايوه/i;
const NO = /\b(no(?! problem)|nope|not|cannot|wait|hold on|change|actually|instead|cancel|remove|add|but|make it|what|how|also|can i)\b|n['’]t\b|\bdont\b|لا/i;

export const saidYes = (text: string | null) => !!text && YES.test(text) && !NO.test(text);

@Injectable()
export class BridgeService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async open() {
    const server = createFoodicsMcpServer(new FoodicsClient(config.foodicsBaseUrl, config.foodicsToken), prismaQuoteStore(this.db));
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "agent-bridge", version: "0.1.0" });
    await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
    return { client, close: () => Promise.all([client.close(), server.close()]) };
  }

  async llmTools(client: Client): Promise<LlmTool[]> {
    const { tools } = await client.listTools();
    return tools.map((t) => {
      const schema = structuredClone(t.inputSchema) as { properties?: Record<string, unknown>; required?: string[] };
      for (const f of INJECTED) delete schema.properties?.[f];
      schema.required = (schema.required ?? []).filter((r) => !INJECTED.includes(r));
      const description = t.name === "find_customer" ? "Look up the caller by their verified caller-ID number." : (t.description ?? "");
      return { type: "function", function: { name: t.name, description, parameters: schema } };
    });
  }

  async call(client: Client, session: CallSession, name: string, rawArgs: Record<string, unknown>): Promise<ToolEvent> {
    const started = Date.now();
    const args: Record<string, unknown> = { ...rawArgs };
    const injected: string[] = [];
    const deny = (error: string, message: string): ToolEvent => ({ tool: name, args: rawArgs, injected, ok: false, result: { error, message }, ms: Date.now() - started });

    for (const f of INJECTED) delete args[f];
    if (name === "find_customer") { args.phone = `+${session.dialCode}${session.phone}`; injected.push("phone"); }
    if (session.orderId && (name === "quote_order" || name === "place_order")) return deny("ORDER_ALREADY_PLACED", "This call's order is already placed and the branch has it. Tell the caller; a new order needs a new call.");
    if (name === "get_last_orders") {
      if (!session.customerId) return deny("CALLER_NOT_IDENTIFIED", "Only the verified caller's own orders can be read.");
      args.customer_id = session.customerId; injected.push("customer_id");
    }
    if (name === "quote_order") {
      // No quote means nothing to place, so this check covers place_order too.
      const who = await this.call(client, session, "find_customer", {});
      if (who.ok && who.result.customer?.is_blacklisted) return deny("CUSTOMER_BLACKLISTED", "This customer can't order by phone. A team member from the branch will call them back.");
      if (session.customerId) { args.customer_id = session.customerId; injected.push("customer_id"); }
      args.session_id = session.id; injected.push("session_id");
      if (session.quoteId) { args.previous_quote_id = session.quoteId; injected.push("previous_quote_id"); }
    }
    if (name === "place_order") {
      if (!session.quoteId || args.quote_id !== session.quoteId) return deny("NOT_THE_LATEST_QUOTE", "Only the most recent quote read to the caller can be placed. Quote again if the cart changed.");
      const quotedTurn = session.quotedTurn ?? 0;
      if (quotedTurn < 0 && session.turns === 1 - quotedTurn && saidYes(session.lastUserText)) {
        // The answer to this total was not heard (voice.controller) and this yes came right after: read it again, and the next yes counts.
        const quote = await this.db.quote.findUniqueOrThrow({ where: { id: session.quoteId } });
        session.quotedTurn = session.turns;
        return deny("ANSWER_NOT_HEARD", `The caller's first answer to the total was not heard, so ask again. Read back exactly these items and this total, then ask "Shall I place it?": ${JSON.stringify(quote.summary)}`);
      }
      if (session.turns <= quotedTurn) return deny("TOTAL_NOT_READ_BACK", "Read the total back and wait for the caller's answer before placing.");
      if (session.turns > quotedTurn + 1) return deny("QUOTE_IS_STALE", "The caller spoke again after hearing the total. Quote again and read the new total back.");
      if (!saidYes(session.lastUserText)) return deny("NO_CLEAR_YES", "The caller's last words were not a clear yes to the total. Ask again.");
      args.caller_confirmed = true;
    }

    const res = await client.callTool({ name, arguments: args });
    const text = (res.content as { type: string; text?: string }[]).find((c) => c.type === "text")?.text ?? "{}";
    const ok = !res.isError;
    let result: any;
    // The MCP SDK reports an unknown tool, bad arguments (-32602) or a crash as plain text.
    try { result = JSON.parse(text); } catch { result = { error: text.startsWith("MCP error -32602") ? "INVALID_ARGUMENTS" : "TOOL_FAILED", message: text }; }

    if (ok && name === "find_customer" && result.status === "FOUND") session.customerId = result.customer.id;
    if (ok && name === "quote_order") { session.quoteId = result.quote_id; session.quotedTurn = session.turns; }
    if ((ok && name === "place_order") || result.error === "ORDER_ALREADY_PLACED") session.orderId = result.order_id;
    return { tool: name, args: rawArgs, injected, ok, result, ms: Date.now() - started };
  }
}
