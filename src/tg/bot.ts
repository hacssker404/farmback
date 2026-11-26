import { Telegraf, Markup } from "telegraf";
import { env } from "../config/env.js";

export const telegramBot = new Telegraf(env.tgApiKey);

export async function launchTelegramBot(): Promise<void> {
  telegramBot.start(async context => {
    const text = "Добро пожаловать! Откройте каталог фермы, чтобы оформить заказ.";
    if (env.webAppUrl) {
      await context.reply(text, Markup.inlineKeyboard([
        Markup.button.webApp("Открыть магазин", env.webAppUrl)
      ]));
    } else {
      await context.reply(`${text}\n\nАдминистратору: задайте WEB_APP_URL в .env.`);
    }
  });
  telegramBot.catch(error => console.error("Telegram bot error:", error));
  await telegramBot.launch();
  console.log("Telegram bot started");
}
