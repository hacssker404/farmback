import app from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase } from "./db/client.js";
import { createSchema } from "./db/schema.js";
import { launchTelegramBot, telegramBot } from "./tg/bot.js";
import { launchVkBot, vk } from "./vk/bot.js";
import { setNotificationClients } from "./services/notifications.js";

async function bootstrap(): Promise<void> {
  await connectDatabase();
  await createSchema();
  setNotificationClients(telegramBot, vk);

  const server = app.listen(env.port, () => console.log(`API listening on http://localhost:${env.port}`));
  try {
    await Promise.all([launchTelegramBot(), launchVkBot()]);
  } catch (error) {
    console.error("Bot startup failed:", error);
    server.close();
    process.exit(1);
  }

  const shutdown = (signal: string) => {
    console.log(`${signal}: shutting down`);
    server.close();
    telegramBot.stop(signal);
    void vk.updates.stop();
    process.exit(0);
  };
  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

bootstrap().catch(error => {
  console.error("Application startup failed:", error);
  process.exit(1);
});
