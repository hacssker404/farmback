import { db } from "./client.js";
import { env } from "../config/env.js";

export async function createSchema(): Promise<void> {
  await db.query(`
    DO $$ BEGIN
      CREATE TYPE roles_type AS ENUM ('ADMIN', 'FARMER', 'CUSTOMER');
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;

    CREATE TABLE IF NOT EXISTS items (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      value NUMERIC(8,0),
      price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
      is_available BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      telegram_id BIGINT UNIQUE,
      vk_id BIGINT UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      in_blacklist BOOLEAN NOT NULL DEFAULT FALSE,
      role roles_type NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT NOW(),
      CHECK (telegram_id IS NOT NULL OR vk_id IS NOT NULL)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      customer_id INTEGER NOT NULL REFERENCES users(id),
      location TEXT NOT NULL,
      status SMALLINT NOT NULL DEFAULT 0 CHECK (status BETWEEN 0 AND 8),
      total NUMERIC(12,2) NOT NULL DEFAULT 0,
      date TIMESTAMP NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES items(id),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      price NUMERIC(12,2) NOT NULL CHECK (price >= 0),
      UNIQUE(order_id, item_id)
    );

    CREATE TABLE IF NOT EXISTS order_history (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status SMALLINT NOT NULL CHECK (status BETWEEN 0 AND 8),
      comment TEXT NOT NULL DEFAULT '',
      actor_user_id INTEGER REFERENCES users(id),
      date TIMESTAMP NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS orders_customer_date_idx ON orders(customer_id, date DESC);
    CREATE INDEX IF NOT EXISTS order_history_order_date_idx ON order_history(order_id, date ASC);
  `);

  await db.query(`
    INSERT INTO users (vk_id, phone, role)
    VALUES ($1, '', 'ADMIN')
    ON CONFLICT (vk_id) DO UPDATE SET role = 'ADMIN';
  `, [env.vkAdminId]);
  await db.query(`
    INSERT INTO users (vk_id, phone, role)
    VALUES ($1, '', 'FARMER')
    ON CONFLICT (vk_id) DO UPDATE SET role = 'FARMER';
  `, [env.vkFarmerId]);

  console.log("Database schema is ready");
}
