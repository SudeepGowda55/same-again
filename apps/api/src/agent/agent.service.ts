import { Inject, Injectable } from "@nestjs/common";
import type { CallSession, Prisma } from "@prisma/client";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../prisma.service";
import { BridgeService, forModel, type LlmTool, type ToolEvent } from "./bridge.service";
import { complete, type Msg } from "./llm";

const SYSTEM = `You answer the phone for "Demo Shawarma House", a fake restaurant used to demo a Foodics integration. You speak English.

How you talk: one or two short spoken sentences per reply. No lists, no markdown, no emojis, never read ids aloud. Prices are Saudi riyals and include 15% VAT; say "riyals".

The call flow:
- The caller was identified from caller ID before the call connected (see the tool results already in the conversation). Greet them by first name. If they have a previous order, offer it in one line, for example "Same chicken shawarma meal with extra garlic and a Pepsi as last time?"
- A modifier option's quantity equals its product's quantity (two meals with extra garlic = garlic quantity 2) unless the caller says otherwise.
- Keep quantities exactly as the caller says them; don't multiply drinks or sides when they change a main.
- Build the cart only from get_menu results, using its product_id and modifier_option_id values. Never invent items, options or prices. If something is unavailable, say so and suggest the closest item.
- Pickup branch: use the branch of their last order unless they ask for another. Only branches that receive online orders can take the order.
- When the cart is complete, call quote_order. Then read back the items and the exact total from the quote and ask "Shall I place it?"
- Call place_order only after the caller clearly says yes to that total. If they change anything, call quote_order again and read the new total.
- After place_order succeeds, give the order number (the reference) and say the branch has it now. Then say goodbye.
- If a tool returns an error, explain it simply and offer what you can do. If the customer is blacklisted, do not take an order; say a team member from the branch will call them back.
- Never discuss anything except ordering from this restaurant.`;

// Some models write the caller's answer after their own question; drop it.
const ASKED = /(shall i place (?:it|that|the order)\?)[\s\S]*/i;

// The model may say an order went through only when one did.
const CLAIMS_PLACED = /\border number\b.*\d|\border #?\d{3,}\b.*\b(in|placed|confirmed)\b|\bhas it now\b|\b(order|it)(?:['’]s| is| has been) (?:now )?(?:in|placed|confirmed)(?=[\s.,!]*(?:$|[.,!]|and\b))|\bi(?:['’]ve| have) placed\b/i;
const NOT_A_CLAIM = /n['’]t\b|\b(not|nothing|once|after|before|until|when|if|last|previous)\b/i;
export const claimsPlaced = (reply: string) => reply.split(/(?<=[.!?])\s+/).some((x) => !x.endsWith("?") && CLAIMS_PLACED.test(x) && !NOT_A_CLAIM.test(x));

const describe = (items: { name: string; quantity: number; options: { name: string }[] }[]) =>
  items.map((i) => `${i.quantity > 1 ? `${i.quantity} ` : ""}${i.name.toLowerCase()}${i.options.length ? ` with ${i.options.map((o) => o.name.toLowerCase()).join(" and ")}` : ""}`).join(", ");

const placedReply = (events: ToolEvent[]) => {
  const p = events.find((e) => e.tool === "place_order" && e.ok);
  return p && `Order ${p.result.reference} is in, and ${p.result.branch} has it now. Goodbye!`;
};

export type TurnResult = { reply: string; events: ToolEvent[]; orderId: string | null; ended: boolean };

@Injectable()
export class AgentService {
  constructor(@Inject(PrismaService) private readonly db: PrismaService, @Inject(BridgeService) private readonly bridge: BridgeService) {}

  // The Call Center guide's flow, done before the model speaks: identify the
  // caller by phone, then load their order history and the menu.
  async start(session: CallSession): Promise<TurnResult> {
    const { client, close } = await this.bridge.open();
    try {
      const messages: Msg[] = [];
      const events: ToolEvent[] = [];
      const run = async (tool: string, args: Record<string, unknown>) => {
        const ev = await this.bridge.call(client, session, tool, args);
        if (!ev.ok) throw new Error(`${tool}: ${ev.result.message}`);
        const id = `pre_${randomUUID().slice(0, 8)}`;
        messages.push({ role: "assistant", content: null, tool_calls: [{ id, type: "function", function: { name: tool, arguments: JSON.stringify(args) } }] });
        messages.push({ role: "tool", tool_call_id: id, content: forModel(ev) });
        events.push(ev);
        return ev;
      };
      const who = await run("find_customer", {});
      let branchId = "9a1f03c2";
      let cue = "The caller is not in the system yet: welcome them and ask what they'd like.";
      if (who.result.status === "FOUND" && who.result.customer.is_blacklisted) cue = "This customer is blacklisted: greet them politely and say a team member from the branch will call them back.";
      else if (who.result.status === "FOUND") {
        const last = await run("get_last_orders", { limit: 3 });
        const prev = last.result.orders?.[0];
        branchId = prev?.branch_id ?? branchId;
        const first = String(who.result.customer.name).split(" ")[0];
        cue = prev
          ? `Greet ${first} by name and offer their last order (${describe(prev.items)}, picked up at ${prev.branch}) as "the same as last time?" in one short sentence.`
          : `Greet ${first} by name and ask what they'd like.`;
      }
      await run("get_menu", { branch_id: branchId });
      messages.push({ role: "user", content: `(The call has just connected. ${cue})` });
      return await this.loop(client, session, messages, events);
    } finally {
      await close();
    }
  }

  async turn(session: CallSession, text: string): Promise<TurnResult> {
    const { client, close } = await this.bridge.open();
    try {
      const events: ToolEvent[] = [];
      session.turns += 1;
      session.lastUserText = text;
      const messages: Msg[] = [...(session.messages as Msg[]), { role: "user", content: text }];
      try {
        return await this.loop(client, session, messages, events);
      } catch (e) {
        // Keep the caller's words and the turn count even when the model is
        // unavailable, so a later "yes" can't place a quote they changed.
        console.error("turn failed", (e as Error).message);
        const placed = placedReply(events);
        const reply = placed ?? "Sorry, the line dropped for a second. Could you say that again?";
        const kept = [...(session.messages as Msg[]), { role: "user" as const, content: text }, { role: "assistant" as const, content: reply }];
        session.replies = [...(session.replies as string[]), reply];
        const failed = [...(session.events as ToolEvent[]), ...events, { tool: "llm", args: {}, injected: [], ok: false, result: { error: "MODEL_UNAVAILABLE", message: (e as Error).message.slice(0, 300) }, ms: 0 }];
        await this.db.callSession.update({ where: { id: session.id }, data: { messages: kept as unknown as Prisma.InputJsonValue, replies: session.replies, turns: session.turns, lastUserText: text, orderId: session.orderId, events: failed as unknown as Prisma.InputJsonValue } });
        return { reply, events, orderId: session.orderId, ended: !!placed };
      }
    } finally {
      await close();
    }
  }

  private async loop(client: Client, session: CallSession, messages: Msg[], events: ToolEvent[]): Promise<TurnResult> {
    const tools: LlmTool[] = await this.bridge.llmTools(client);
    let reply = "";
    for (let step = 0; step < 6; step++) {
      const msg = await complete([{ role: "system", content: SYSTEM }, ...messages], tools);
      if (process.env.LOG_LLM) console.log(`llm ${msg.model} tokens=${msg.usage}`);
      let content = msg.tool_calls?.length ? msg.content : msg.content?.replace(ASKED, "$1");
      if (content && !msg.tool_calls?.length && !session.orderId && claimsPlaced(content)) content = "Sorry, I can't confirm that order yet. Shall I price it again and read the total back?";
      messages.push({ role: "assistant", content: content ?? null, ...(msg.tool_calls?.length && { tool_calls: msg.tool_calls }) });
      if (!msg.tool_calls?.length) { reply = (content ?? "").trim(); break; }
      for (const tc of msg.tool_calls) {
        let args: Record<string, unknown> = {};
        try { args = JSON.parse(tc.function.arguments || "{}"); } catch { /* model sent bad JSON; the tool will say what's missing */ }
        const ev = await this.bridge.call(client, session, tc.function.name, args).catch((e: Error): ToolEvent => (
          { tool: tc.function.name, args, injected: [], ok: false, result: { error: "TOOL_FAILED", message: e.message }, ms: 0 }));
        events.push(ev);
        messages.push({ role: "tool", tool_call_id: tc.id, content: forModel(ev) });
      }
    }
    const placed = placedReply(events);
    if (!reply) reply = placed ?? "Sorry, give me one moment. Could you say that again?";
    const replies = [...(session.replies as string[]), reply];
    const allEvents = [...(session.events as ToolEvent[]), ...events];
    await this.db.callSession.update({
      where: { id: session.id },
      data: {
        messages: messages as unknown as Prisma.InputJsonValue, replies, events: allEvents as unknown as Prisma.InputJsonValue,
        turns: session.turns, lastUserText: session.lastUserText, customerId: session.customerId,
        quoteId: session.quoteId, quotedTurn: session.quotedTurn, orderId: session.orderId,
      },
    });
    session.replies = replies;
    return { reply, events, orderId: session.orderId, ended: !!placed || (!!session.orderId && /bye/i.test(reply)) };
  }
}
