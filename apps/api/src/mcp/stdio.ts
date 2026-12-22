// Run same-again-mcp over stdio for any MCP client (Claude Desktop, Cursor...).
// FOODICS_BASE_URL and FOODICS_TOKEN pick the API; quotes live in memory.
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { config } from "../config";
import { FoodicsClient } from "./foodics-client";
import { memoryQuoteStore } from "./quote-store";
import { createFoodicsMcpServer } from "./server";

createFoodicsMcpServer(new FoodicsClient(config.foodicsBaseUrl, config.foodicsToken), memoryQuoteStore())
  .connect(new StdioServerTransport())
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
