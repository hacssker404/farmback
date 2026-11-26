export enum OrderStatus {
  CREATED = 0,
  WAITING_ADMIN = 1,
  REJECTED_ADMIN = 2,
  WAITING_FARMER = 3,
  REJECTED_FARMER = 4,
  APPROVED = 5,
  PREPARING = 6,
  SHIPPED = 7,
  DELIVERED = 8
}

export const orderStatusLabels: Record<OrderStatus, string> = {
  [OrderStatus.CREATED]: "Заказ создан",
  [OrderStatus.WAITING_ADMIN]: "Ожидает подтверждения администратора",
  [OrderStatus.REJECTED_ADMIN]: "Отклонён администратором",
  [OrderStatus.WAITING_FARMER]: "Ожидает подтверждения фермера",
  [OrderStatus.REJECTED_FARMER]: "Отклонён фермером",
  [OrderStatus.APPROVED]: "Заказ подтверждён",
  [OrderStatus.PREPARING]: "Заказ собирается",
  [OrderStatus.SHIPPED]: "Заказ отправлен",
  [OrderStatus.DELIVERED]: "Заказ доставлен"
};

export interface CreateOrderItem {
  itemId: number;
  quantity: number;
}

export interface CreateOrderInput {
  phone: string;
  location: string;
  items: CreateOrderItem[];
}
