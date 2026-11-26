import { Telegraf } from "telegraf";
import { VK } from "vk-io";
import { env } from "../config/env.js";
import { OrderStatus } from "../types/order.js";

let telegram: Telegraf | null = null;
let vk: VK | null = null;
export function setNotificationClients(tg: Telegraf, vkClient: VK): void {
  telegram = tg;
  vk = vkClient;
}

export type OrderNotice = {
  id: number; location: string; total: string; phone: string; telegramId: string;
  items: Array<{ name: string; quantity: number; price: string }>;
};

function orderText(order: OrderNotice): string {
  const items = order.items.map(item => `• ${item.name} × ${item.quantity} (${(Number(item.price) * item.quantity).toFixed(2)} ₽)`).join("\n");
  return `Заказ №${order.id}\n\n${items}\n\nИтого: ${Number(order.total).toFixed(2)} ₽\nАдрес: ${order.location}\nТелефон: ${order.phone}`;
}

async function sendVk(peerId: number, orderId: number, message: string, buttons: Array<{ label: string; status: OrderStatus; color: string }>): Promise<void> {
  if (!vk) return;
  const keyboard = {
    inline: true,
    buttons: buttons.map(button => [{
      action: { type: "text", label: button.label, payload: JSON.stringify({ orderId, status: button.status }) },
      color: button.color
    }])
  };
  await vk.api.messages.send({ peer_id: peerId, random_id: 0, message, keyboard: JSON.stringify(keyboard) });
}

export async function notifyAdmin(order: OrderNotice): Promise<void> {
  const text = `Новый заказ №${order.id}\n\n${orderText(order)}`;
  await sendVk(env.vkAdminId, order.id, text, [
    { label: "Подтвердить", status: OrderStatus.WAITING_FARMER, color: "positive" },
    { label: "Отклонить", status: OrderStatus.REJECTED_ADMIN, color: "negative" }
  ]);
}

export async function notifyFarmer(order: OrderNotice): Promise<void> {
  await sendVk(env.vkFarmerId, order.id, `Администратор подтвердил заказ. Требуется ваше решение.\n\n${orderText(order)}`, [
    { label: "Принять заказ", status: OrderStatus.APPROVED, color: "positive" },
    { label: "Отклонить", status: OrderStatus.REJECTED_FARMER, color: "negative" }
  ]);
}

export async function notifyCustomer(order: OrderNotice, statusText: string): Promise<void> {
  if (!telegram || !order.telegramId) return;
  try {
    await telegram.telegram.sendMessage(Number(order.telegramId), `Обновление заказа №${order.id}\nСтатус: ${statusText}`);
  } catch (error) {
    console.error("Could not notify Telegram customer:", error);
  }
}

export async function notifyFarmerNextStep(order: OrderNotice, label: string, status: OrderStatus): Promise<void> {
  await sendVk(env.vkFarmerId, order.id, `Обновление заказа №${order.id}. Следующий этап: ${label}.\n\n${orderText(order)}`, [
    { label, status, color: "primary" }
  ]);
}
