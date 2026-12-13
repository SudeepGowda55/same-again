import { All, Controller, Inject, Req, Res } from "@nestjs/common";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Request, Response } from "express";
import { config } from "../config";
import { PrismaService } from "../prisma.service";
import { FoodicsClient } from "./foodics-client";
import { prismaQuoteStore } from "./quote-store";
import { createFoodicsMcpServer } from "./server";

// Stateless Streamable HTTP endpoint, so any MCP client can use the same tools
// the voice agent uses.
@Controller("mcp")
export class McpController {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  @All()
  async handle(@Req() req: Request, @Res() res: Response) {
    if (req.method !== "POST") {
      res.status(405).json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed. POST JSON-RPC to /mcp." }, id: null });
      return;
    }
    const server = createFoodicsMcpServer(new FoodicsClient(config.foodicsBaseUrl, config.foodicsToken), prismaQuoteStore(this.db));
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }
}
