import { db } from "../db/client.js";
import { OrderStatus, orderStatusLabels, type CreateOrderInput } from "../types/order.js";
import { notifyAdmin, notifyFarmer, notifyFarmerNextStep, notifyCustomer, type OrderNotice } from "./notifications.js";

const allowedTransitions: Record<number, number[]> = {
  [OrderStatus.WAITING_ADMIN]: [OrderStatus.REJECTED_ADMIN, OrderStatus.WAITING_FARMER],
  [OrderStatus.WAITING_FARMER]: [OrderStatus.REJECTED_FARMER, OrderStatus.APPROVED],
  [OrderStatus.APPROVED]: [OrderStatus.PREPARING],
  [OrderStatus.PREPARING]: [OrderStatus.SHIPPED],
  [OrderStatus.SHIPPED]: [OrderStatus.DELIVERED]
};

export async function createOrder(customerId: number, input: CreateOrderInput) {
  if (!input.phone.trim() || !input.location.trim() || !input.items.length) {
    throw new Error("Укажите телефон, адрес и хотя бы один товар");
  }
  const uniqueIds = new Set(input.items.map(item => item.itemId));
  if (uniqueIds.size !== input.items.length || input.items.some(item => !Number.isInteger(item.itemId) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 999)) {
    throw new Error("Некорректный состав заказа");
  }

  const order = await db.transaction(async query => {
    await query(`UPDATE users SET phone = $1 WHERE id = $2`, [input.phone.trim(), customerId]);
    const ids = input.items.map(item => item.itemId);
    const products = await query<{ id: number; price: string; name: string }>(
      `SELECT id, name, price::text FROM items WHERE id = ANY($1::int[]) AND is_available = TRUE`, [ids]
    );
    if (products.rowCount !== ids.length) throw new Error("Один или несколько товаров недоступны");
    const productMap = new Map(products.rows.map(product => [product.id, product]));
    let total = 0;
    for (const item of input.items) total += Number(productMap.get(item.itemId)!.price) * item.quantity;

    const created = await query<{ id: number }>(
      `INSERT INTO orders (customer_id, location, status, total)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [customerId, input.location.trim(), OrderStatus.WAITING_ADMIN, total.toFixed(2)]
    );
    const orderId = created.rows[0]!.id;
    for (const item of input.items) {
      const product = productMap.get(item.itemId)!;
      await query(
        `INSERT INTO order_items (order_id, item_id, quantity, price) VALUES ($1, $2, $3, $4)`,
        [orderId, item.itemId, item.quantity, product.price]
      );
    }
    await query(
      `INSERT INTO order_history (order_id, status, comment) VALUES ($1, $2, $3)`,
      [orderId, OrderStatus.WAITING_ADMIN, "Заказ отправлен администратору"]
    );
    return { id: orderId, total };
  });

  const details = await getOrderDetails(order.id);
  try { await notifyAdmin(details); }
  catch (error) { console.error("Could not notify VK administrator:", error); }
  return details;
}

export async function getOrderDetails(orderId: number): Promise<OrderNotice & Record<string, any> & { customerId: number; status: number; date: Date; updatedAt: Date }> {
  const result = await db.query<OrderNotice & Record<string, any> & { customerId: number; status: number; date: Date; updatedAt: Date }>(
    `SELECT o.id, o.customer_id AS "customerId", o.location, o.status, o.total::text AS total,
            o.date, o.updated_at AS "updatedAt", u.telegram_id::text AS "telegramId", u.phone,
            COALESCE(json_agg(json_build_object('itemId', i.id, 'name', i.name, 'quantity', oi.quantity,
              'price', oi.price::text) ORDER BY i.name) FILTER (WHERE i.id IS NOT NULL), '[]') AS items
     FROM orders o JOIN users u ON u.id = o.customer_id
     LEFT JOIN order_items oi ON oi.order_id = o.id
     LEFT JOIN items i ON i.id = oi.item_id
     WHERE o.id = $1 GROUP BY o.id, u.telegram_id, u.phone`, [orderId]
  );
  if (!result.rowCount) throw new Error("Заказ не найден");
  return result.rows[0]!;
}

export async function listCustomerOrders(customerId: number) {
  const result = await db.query(
    `SELECT o.id, o.location, o.status, o.total::text AS total, o.date, o.updated_at AS "updatedAt",
            COALESCE(json_agg(json_build_object('itemId', i.id, 'name', i.name, 'quantity', oi.quantity,
              'price', oi.price::text) ORDER BY i.name) FILTER (WHERE i.id IS NOT NULL), '[]') AS items
     FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
     LEFT JOIN items i ON i.id = oi.item_id
     WHERE o.customer_id = $1 GROUP BY o.id ORDER BY o.date DESC`, [customerId]
  );
  return result.rows;
}

export async function getCustomerOrder(orderId: number, customerId: number) {
  const result = await db.query(
    `SELECT o.id, o.location, o.status, o.total::text AS total, o.date, o.updated_at AS "updatedAt",
            COALESCE(json_agg(json_build_object('itemId', i.id, 'name', i.name, 'quantity', oi.quantity,
              'price', oi.price::text) ORDER BY i.name) FILTER (WHERE i.id IS NOT NULL), '[]') AS items
     FROM orders o LEFT JOIN order_items oi ON oi.order_id = o.id
     LEFT JOIN items i ON i.id = oi.item_id
     WHERE o.id = $1 AND o.customer_id = $2 GROUP BY o.id`, [orderId, customerId]
  );
  if (!result.rowCount) throw new Error("Заказ не найден");
  const history = await db.query<{ status: number; comment: string; date: Date }>(
    `SELECT status, comment, date FROM order_history WHERE order_id = $1 ORDER BY date ASC`, [orderId]
  );
  return { ...result.rows[0], history: history.rows.map(row => ({ ...row, label: orderStatusLabels[row.status as OrderStatus] })) };
}

export async function transitionOrder(orderId: number, nextStatus: OrderStatus, actorVkId: number, comment = "") {
  const actor = await db.query<{ id: number; role: string }>(
    `SELECT id, role FROM users WHERE vk_id = $1 AND in_blacklist = FALSE`, [actorVkId]
  );
  if (!actor.rowCount) throw new Error("Пользователь VK не зарегистрирован");
  const role = actor.rows[0]!.role;
  const requiredRole = nextStatus === OrderStatus.REJECTED_ADMIN || nextStatus === OrderStatus.WAITING_FARMER ? "ADMIN" : "FARMER";
  if (role !== requiredRole) throw new Error("Недостаточно прав для этого действия");

  await db.transaction(async query => {
    const current = await query<{ status: number }>(`SELECT status FROM orders WHERE id = $1 FOR UPDATE`, [orderId]);
    if (!current.rowCount) throw new Error("Заказ не найден");
    const currentStatus = current.rows[0]!.status;
    if (!allowedTransitions[currentStatus]?.includes(nextStatus)) throw new Error("Недопустимый переход статуса");
    await query(`UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2`, [nextStatus, orderId]);
    await query(
      `INSERT INTO order_history (order_id, status, comment, actor_user_id) VALUES ($1, $2, $3, $4)`,
      [orderId, nextStatus, comment || orderStatusLabels[nextStatus], actor.rows[0]!.id]
    );
  });

  const details = await getOrderDetails(orderId);
  try {
    if (nextStatus === OrderStatus.WAITING_FARMER) await notifyFarmer(details);
    if (nextStatus === OrderStatus.APPROVED) await notifyFarmerNextStep(details, "Начать сборку", OrderStatus.PREPARING);
    if (nextStatus === OrderStatus.PREPARING) await notifyFarmerNextStep(details, "Заказ собран, отправить", OrderStatus.SHIPPED);
    if (nextStatus === OrderStatus.SHIPPED) await notifyFarmerNextStep(details, "Подтвердить доставку", OrderStatus.DELIVERED);
    await notifyCustomer(details, orderStatusLabels[nextStatus]);
  } catch (error) {
    console.error("Order status saved, but notification failed:", error);
  }
  return details;
}
