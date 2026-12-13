import { Controller, Get, Module } from "@nestjs/common";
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

@Module({
  controllers: [HealthController, FoodicsController, McpController, VoiceController],
  providers: [PrismaService, BridgeService, AgentService],
})
export class AppModule {}
