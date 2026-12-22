# Same Again

**“Same as last time?”** A phone-order voice agent for Foodics restaurants. It recognises the caller from caller ID, offers their usual order, takes changes from the real menu, reads back the total with 15% VAT, and puts the order on the branch's cashier screen only after a clear yes.

Live: https://same-again.sudeepgowda.tech · Call it: https://same-again.sudeepgowda.tech/call · Cashier screen: https://same-again.sudeepgowda.tech/cashier · Walkthrough on YouTube: https://youtu.be/1vpd_9FfY9g

> **Unofficial demo by Sudeep B D. Not affiliated with Foodics.** It is built only from Foodics' public developer docs. The restaurant, menu, customers, phone numbers and orders are all fake, and no Foodics system is called: the API it talks to is a mock shaped like the documented Foodics API v5, behind a `FOODICS_BASE_URL` designed to point at the Foodics sandbox (not yet tested against it).

https://github.com/user-attachments/assets/cf3238ea-c9ae-4d7d-bc9a-22d4b6133131

The walkthrough is a real call, recorded from a local run of this repo against the same database, with OpenAI `gpt-5.4-mini` as the agent model. It was recorded before speech-to-text moved from Groq Whisper to Deepgram Nova-3. The hosted demo runs the same agent on Groq's free tier, with Kimi K3.1 on Amazon Bedrock as the fallback, so its replies can be a little slower when the free per-minute budget is busy.

## Why

Foodics runs POS and payments for 40,000+ restaurant branches across the GCC and North Africa and publishes a [Call Center Integration guide](https://developers.foodics.com/guides/call_center_integration) for partners. Phone orders are still taken by people who look the caller up, read the menu and key the order in. Most callers order the same thing again. Same Again shows an agent that takes the order itself, through tools with hard boundaries: it can only read the caller's own history, it can't invent prices, and it can only place the newest quote, right after the caller says yes.

## What a call looks like

1. Caller ID `+966 55 123 4567` comes in. Before anyone speaks, the bridge calls `find_customer` and `get_last_orders` (the guide's lookup order).
2. *“Hi Ahmed, same chicken shawarma meal with extra garlic and a Pepsi as last time?”*
3. *“Make it two meals, and one water instead of the Pepsi.”* The agent builds the cart from `get_menu`.
4. `quote_order` prices it with `/orders_calculator`: *“Two meals with extra garlic and a water, 52 riyals. Shall I place it?”*
5. *“Yes, please.”* `place_order` posts the stored order, and ticket **#1046** drops onto the Olaya cashier screen.

## Architecture

```
Browser (Next.js)  ── mic audio ──►  voice loop: Deepgram Nova-3 → Groq LLM (tool calling) → Fish Audio TTS (streamed)
                                          │
                                          ▼
                                agent-bridge (NestJS, MCP client)
                                  · injects phone / customer_id / session_id
                                  · place_order only on the newest quote, read back last turn, followed by a clear yes
                                          │  MCP (in-process; also /mcp over Streamable HTTP and stdio)
                                          ▼
                                same-again-mcp (5 tools, zod schemas)
                                          │  HTTP, FOODICS_BASE_URL
                                          ▼
                           Foodics API v5 mock (NestJS + Postgres via Prisma)
                                          ▲
Cashier screen (Next.js) ── polls GET /orders every 2 s ──┘
```

| Part | Where | Notes |
|---|---|---|
| Foodics v5 mock | `apps/api/src/foodics` | `/whoami`, `/settings`, `/branches`, `/products?include=modifiers`, `/customers?filter[phone]=`, `POST /customers`, `/orders?filter[customer_id]=`, `POST /orders_calculator`, `POST /orders`. JSON:API-style `{ data, links, meta }`, Bearer token, Laravel-style 422 errors. |
| same-again-mcp | `apps/api/src/mcp` | `find_customer`, `get_last_orders`, `get_menu`, `quote_order`, `place_order`. Runs over stdio (`npm run mcp:stdio`), Streamable HTTP (`/mcp`) or in-process. Foodics' own MCP server is read-only; this one adds quoting and placing an order. The raw `/mcp` endpoint is open because the data is fake; the caller and yes checks live in the bridge, which the voice agent goes through. |
| agent-bridge | `apps/api/src/agent/bridge.service.ts` | The only path from the voice agent's model to the POS API. Strips identity fields from the schemas the model sees and fills them from the verified session. |
| Voice loop | `apps/api/src/agent` | Deepgram Nova-3 speech-to-text with menu keyterms (Groq `whisper-large-v3-turbo` as backup); Groq `gpt-oss-20b` with tool calling, rotating to `gpt-oss-120b` and `qwen3.8-27b` when a free-tier per-minute budget runs out, then Kimi K3.1 on Amazon Bedrock; Fish Audio `s2.1-pro-free` voice streamed as MP3. |
| Web | `apps/web` | Story page, `/call`, `/cashier`, `/how` (asks the MCP server for `tools/list` live). |

## Guardrails

- **Identity is not the model's to choose.** `find_customer` always uses the session's caller ID; `get_last_orders` only reads that customer.
- **Prices never come from the model.** `quote_order` fills unit prices from the menu and asks `/orders_calculator` for totals; the agent reads the total from the quote.
- **Nothing changes at the last step.** `place_order` takes only a `quote_id`. The exact `/orders` body was stored when the quote was made.
- **A yes must come right after the quote.** Only the newest quote, read back in the turn just before, and the caller's next words must be a clear yes. Any other turn makes the quote stale; if the caller's answer can't be heard, the total is read back again.
- **Retries can't double-order.** The order UUIDv4 is generated once per call, and every new quote in that call keeps it. A retry, or an earlier request that arrives late, hits Foodics' documented `422 {"errors":{"id":["Duplicate ID."]}}`, and the agent gets the order that exists.
- **Blacklisted callers can't order.** The bridge refuses to price an order for a blacklisted customer. This and phone lookup first are test cases in the Call Center guide.
- **This demo's own checks.** Branches with `receives_online_orders: false` are refused with an alternative, and inactive items are explained. New callers are not saved as customers yet.

## Public docs it follows

- [Call Center Integration](https://developers.foodics.com/guides/call_center_integration): customer by phone → order history (the mock also serves whoami and settings).
- [Making Orders](https://developers.foodics.com/guides/making-orders): `orders_calculator`, client-generated UUIDv4 ids, the Duplicate ID error, order types and statuses.
- [Order Calculation Formulas](https://developers.foodics.com/guides/order-calculation-formulas): tax-inclusive totals.

The mock implements the subset of fields this flow needs; field names follow the docs, but it is not Foodics' schema.

## Run it

Node 22, Postgres.

```bash
# API: mock + MCP server + bridge + voice loop
cd apps/api
cp .env.example .env          # add DEEPGRAM_API_KEY, GROQ_API_KEY and FISH_API_KEY (AWS_BEARER_TOKEN_BEDROCK optional)
npm install
npx prisma db push && npm run seed
npm run dev                   # http://localhost:8791

# Web
cd ../web
cp .env.example .env.local
npm install
npm run dev                   # http://localhost:3000
```

Use the MCP server from any MCP client:

```json
{ "mcpServers": { "same-again": {
  "command": "npx", "args": ["tsx", "--env-file=.env", "src/mcp/stdio.ts"],
  "cwd": "/path/to/same-again/apps/api" } } }
```

`FOODICS_BASE_URL` and `FOODICS_TOKEN` are designed to point at the Foodics sandbox. That is not yet tested; it needs extra includes, OAuth and real branch ids.

## Roadmap

- **Real telephony.** Put the same bridge behind a SIP or WhatsApp voice gateway; the `/tools/:name` endpoints already serve lookup, menu and quotes; placing also needs the caller's transcript passed in, which is not wired yet.
- **Arabic.** The demo is English only today; it needs Arabic speech-to-text, a Saudi-dialect voice and bilingual prompts.
- **Hand off to the Foodics call center module.** When a caller needs a person, open `console.foodics.com/orders?phone=…` for the agent, as the guide describes.
- **Delivery orders.** Type 3 with `customer_address_id`, delivery zones and charges.

## Built by

Sudeep B D, backend and full-stack engineer (TypeScript, NestJS, PostgreSQL, payments and integrations). [LinkedIn](https://www.linkedin.com/in/sudeepgowda) · [GitHub](https://github.com/SudeepGowda55) · [Portfolio](https://sudeepgowda.tech)

MIT licence.
