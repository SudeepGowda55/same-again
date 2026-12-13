import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { config } from "./config";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ["error", "warn"] });
  app.enableCors();
  app.set("trust proxy", true);
  app.set("query parser", "extended");
  await app.listen(config.port);
  console.log(`same-again api on :${config.port}`);
}
bootstrap();
