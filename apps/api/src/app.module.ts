import { Controller, Get, Headers, Module } from "@nestjs/common";
import { createHash } from "node:crypto";
import { configured, pingBedrock } from "./agent/llm";
import { AgentService } from "./agent/agent.service";
import { BridgeService } from "./agent/bridge.service";
import { VoiceController } from "./agent/voice.controller";
import { FoodicsController } from "./foodics/foodics.controller";
import { McpController } from "./mcp/mcp.controller";
import { PrismaService } from "./prisma.service";

@Controller()
class HealthController {
  @Get()
  root() {
    return { name: "same-again-api", note: "Unofficial demo by Sudeep B D. Not affiliated with Foodics.", endpoints: ["/v5 (Foodics-shaped mock)", "/mcp", "/voice/session", "/voice/turn", "/tools/:name"] };
  }
}

@Controller("health")
class LlmHealthController {
  @Get("llm")
  async llm(@Headers("x-check") check?: string) {
    const key = process.env.AWS_BEARER_TOKEN_BEDROCK ?? "";
    const proof = key ? createHash("sha256").update(key).digest("hex") : null;
    return { configured: configured(), bedrockCall: proof && check === proof ? await pingBedrock() : "send x-check: sha256(key) to run a live call" };
  }
}

@Module({
  controllers: [HealthController, LlmHealthController, FoodicsController, McpController, VoiceController],
  providers: [PrismaService, BridgeService, AgentService],
})
export class AppModule {}
