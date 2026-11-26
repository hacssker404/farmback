import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { telegramAuth } from "./middleware/auth.js";
import { itemsRouter } from "./routes/items.js";
import { ordersRouter } from "./routes/orders.js";

const app = express();
app.use(cors({ origin: env.frontendUrl.split(",").map(value => value.trim()), credentials: false }));
app.use(express.json({ limit: "1mb" }));

app.get("/health", (_req, res) => res.json({ status: "ok" }));

app.use("/api", telegramAuth);
app.use("/api/items", itemsRouter);
app.use("/api/orders", ordersRouter);
app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(error);
  const message = error instanceof Error ? error.message : "Internal server error";
  const status = /не найден/i.test(message) ? 404 : /некоррект|укажите|недоступны/i.test(message) ? 400 : 500;
  res.status(status).json({ error: message });
});

export default app;
