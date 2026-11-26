export type UserRole = "ADMIN" | "FARMER" | "CUSTOMER";

export interface AuthenticatedUser {
  id: number;
  telegramId: string;
  phone: string;
  role: UserRole;
}
