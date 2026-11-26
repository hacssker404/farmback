import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { db } from "../db/client.js";
import type { AuthenticatedUser } from "../types/user.js";

declare global {
  namespace Express {
    interface Request { user?: AuthenticatedUser }
  }
}

function verifyTelegramInitData(initData: string): { id: string } | null {
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return null;
  params.delete("hash");
  const dataCheckString = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}=${value}`).join("\n");
  const secretKey = createHmac("sha256", "WebAppData").update(env.tgApiKey).digest();
  const calculated = createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
  const a = Buffer.from(calculated, "hex");
  const b = Buffer.from(hash, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  const authDate = Number(params.get("auth_date"));
  if (!authDate || Date.now() / 1000 - authDate > 86400) return null;
  const userJson = params.get("user");
  if (!userJson) return null;
  try {
    const user = JSON.parse(userJson) as { id?: number };
    return user.id ? { id: String(user.id) } : null;
  } catch {
    return null;
  }
}

export async function telegramAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const initData = req.header("x-telegram-init-data");
    let telegramId: string | undefined;

    if (initData) {
      const verified = verifyTelegramInitData(initData);
      if (!verified) {
        res.status(401).json({ error: "Invalid Telegram WebApp authentication data" });
        return;
      }
      telegramId = verified.id;
    } else if (env.nodeEnv === "development" && env.devTelegramId) {
      telegramId = String(env.devTelegramId);
    }

    if (!telegramId) {
      res.status(401).json({ error: "Telegram authentication required" });
      return;
    }

    const result = await db.query<AuthenticatedUser & Record<string, any> & { telegram_id: string }>(
      `SELECT id, telegram_id::text AS "telegramId", telegram_id::text AS "telegram_id", phone, role
       FROM users WHERE telegram_id = $1 AND in_blacklist = FALSE`, [telegramId]
    );

    if (result.rowCount === 0) {
      const created = await db.query<AuthenticatedUser & Record<string, any>>(
        `INSERT INTO users (telegram_id, phone, role) VALUES ($1, '', 'CUSTOMER')
         ON CONFLICT (telegram_id) DO UPDATE SET telegram_id = EXCLUDED.telegram_id
         RETURNING id, telegram_id::text AS "telegramId", phone, role`, [telegramId]
      );
      req.user = created.rows[0];
    } else {
      req.user = result.rows[0];
    }
    next();
  } catch (error) {
    next(error);
  }
}
