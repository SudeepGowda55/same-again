import { Body, Controller, Get, Headers, HttpException, Inject, Param, Post, Req, Res, UploadedFile, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Request, Response } from "express";
import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { config } from "../config";
import { PrismaService } from "../prisma.service";
import { AgentService } from "./agent.service";
import { BridgeService } from "./bridge.service";
import { speak, transcribe } from "./speech";

// Best-effort per-instance limiter; the caps that hold across instances are
// the per-call turn limit and the daily call count.
const calls = new Map<string, number[]>();
function limit(ip: string) {
  const now = Date.now();
  const recent = (calls.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= config.maxCallsPerHourPerIp) throw new HttpException({ message: "Too many demo calls from this address. Try again in an hour." }, 429);
  calls.set(ip, [...recent, now]);
}

// Saudi mobile numbers in any common format -> dial code 966 + 9 digits.
export function normalisePhone(input: string) {
  const d = String(input ?? "").replace(/\D/g, "").replace(/^00/, "");
  const local = d.startsWith("966") ? d.slice(3) : d.replace(/^0/, "");
  if (!/^5\d{8}$/.test(local)) throw new HttpException({ message: "Enter a Saudi mobile number, for example +966 55 123 4567." }, 400);
  return local;
}

const ipOf = (req: Request) => String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "").split(",")[0].trim();

@Controller()
export class VoiceController {
  constructor(
    @Inject(PrismaService) private readonly db: PrismaService,
    @Inject(AgentService) private readonly agent: AgentService,
    @Inject(BridgeService) private readonly bridge: BridgeService,
  ) {}

  @Post("voice/session")
  async start(@Body() body: { phone?: string }, @Req() req: Request) {
    const phone = normalisePhone(body.phone ?? "");
    limit(ipOf(req));
    const today = await this.db.callSession.count({ where: { createdAt: { gte: new Date(Date.now() - 24 * 3600_000) } } });
    if (today >= config.maxCallsPerDay) throw new HttpException({ message: "The demo has taken all its calls for today. Please try again tomorrow." }, 429);
    const session = await this.db.callSession.create({ data: { id: randomBytes(12).toString("hex"), phone, ip: ipOf(req) } });
    const r = await this.agent.start(session).catch((e: Error) => {
      console.error("start failed", e.message);
      throw new HttpException({ message: "The line is busy. Please start the call again." }, 503);
    });
    return { session_id: session.id, reply: r.reply, audio_url: `/voice/speech/${session.id}/0`, events: r.events, order_id: r.orderId, ended: r.ended };
  }

  @Post("voice/turn")
  @UseInterceptors(FileInterceptor("audio", { limits: { fileSize: 1_000_000 } }))
  async turn(@Body() body: { session_id?: string; text?: string }, @UploadedFile() audio?: Express.Multer.File) {
    const session = await this.db.callSession.findUnique({ where: { id: body.session_id ?? "" } });
    if (!session) throw new HttpException({ message: "Call not found. Start a new call." }, 404);
    if (session.turns >= config.maxTurnsPerCall) throw new HttpException({ message: "This demo call is over its turn limit. Start a new call." }, 429);
    if (session.orderId && session.turns > Math.abs(session.quotedTurn ?? 0) + 3) throw new HttpException({ message: "This call already placed its order." }, 409);
    // The caller may have asked for a change we didn't hear, so the turn still
    // counts. A negative quotedTurn is the turn whose answer to the total was
    // unheard; the bridge has the total read again only on the very next turn.
    const unheard = async () => {
      if (audio && !session.orderId) await this.db.callSession.update({ where: { id: session.id }, data: { turns: { increment: 1 }, lastUserText: null, ...(session.turns === Math.abs(session.quotedTurn ?? NaN) && { quotedTurn: -(session.turns + 1) }) } });
    };
    const text = audio?.buffer?.length ? await transcribe(audio.buffer, audio.mimetype).catch(async (e: Error) => {
      console.error("transcription failed", e.message);
      await unheard();
      throw new HttpException({ message: "I couldn't hear that. Please try again or type it." }, 502);
    }) : String(body.text ?? "").slice(0, 500).trim();
    if (!text) {
      await unheard();
      return { transcript: "", reply: null, audio_url: null, events: [], order_id: session.orderId, ended: false };
    }
    const r = await this.agent.turn(session, text);
    const index = (session.replies as string[]).length - 1;
    return { transcript: text, reply: r.reply, audio_url: `/voice/speech/${session.id}/${index}`, events: r.events, order_id: r.orderId, ended: r.ended };
  }

  // Streams the agent's reply as speech. Only replies the agent actually gave
  // in this call can be spoken, so the endpoint can't be used as a free TTS.
  @Get("voice/speech/:id/:index")
  async speech(@Param("id") id: string, @Param("index") index: string, @Res() res: Response) {
    const session = await this.db.callSession.findUnique({ where: { id }, select: { replies: true } });
    const text = (session?.replies as string[] | undefined)?.[Number(index)];
    if (!text) { res.status(404).end(); return; }
    const tts = await speak(text);
    if (!tts.ok || !tts.body) { res.status(502).json({ message: "Speech service unavailable" }); return; }
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "private, max-age=3600");
    Readable.fromWeb(tts.body as any).pipe(res);
  }

  @Get("voice/session/:id")
  async get(@Param("id") id: string) {
    const s = await this.db.callSession.findUnique({ where: { id } });
    if (!s) throw new HttpException({ message: "Not found" }, 404);
    return { session_id: s.id, turns: s.turns, replies: s.replies, events: s.events, order_id: s.orderId };
  }

  // Server tools for an external voice platform (ElevenLabs, Vapi, a SIP
  // gateway...): one endpoint per tool, with the same guardrails. Placing is
  // always refused here until the caller's transcript is passed in too.
  @Post("tools/:name")
  async tool(@Param("name") name: string, @Headers("x-session-id") sid: string, @Body() args: Record<string, unknown>) {
    const session = await this.db.callSession.findUnique({ where: { id: sid ?? "" } });
    if (!session) throw new HttpException({ message: "Unknown x-session-id" }, 401);
    const { client, close } = await this.bridge.open();
    try {
      const ev = await this.bridge.call(client, session, name, args ?? {});
      await this.db.callSession.update({ where: { id: session.id }, data: { customerId: session.customerId, quoteId: session.quoteId, quotedTurn: session.quotedTurn, orderId: session.orderId } });
      return ev;
    } finally {
      await close();
    }
  }
}
