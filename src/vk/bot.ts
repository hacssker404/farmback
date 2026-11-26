import { VK } from "vk-io";
import { env } from "../config/env.js";
import { transitionOrder } from "../services/order.service.js";
import { OrderStatus } from "../types/order.js";

export const vk = new VK({ token: env.vkApiKey });

export async function launchVkBot(): Promise<void> {
  vk.updates.on("message_new", async context => {
    const payload = context.messagePayload as { orderId?: number; status?: number } | undefined;
    if (!payload?.orderId || payload.status === undefined) return;
    try {
      await transitionOrder(Number(payload.orderId), Number(payload.status) as OrderStatus, Number(context.senderId));
      await context.send("Действие выполнено. Статус заказа обновлён.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Не удалось обработать действие";
      await context.send(`Ошибка: ${message}`);
    }
  });
  await vk.updates.startPolling();
  console.log("VK bot started");
}
