import { Logger } from "@nestjs/common";

import { createApp } from "./create-app.ts";
import { loadConfig } from "./config.ts";

async function bootstrap() {
  // Fail before Nest starts, with the .env message, not a stack trace.
  const config = loadConfig();
  const app = await createApp(config);
  await app.listen(config.API_PORT, "0.0.0.0");
  Logger.log(`API ouvindo na porta ${config.API_PORT}`, "Bootstrap");
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
