import { Router } from "express";
import { db } from "../db/client.js";

export const itemsRouter = Router();
itemsRouter.get("/", async (_req, res, next) => {
  try {
    const result = await db.query(
      `SELECT id, name, value::text AS value, price::text AS price FROM items WHERE is_available = TRUE ORDER BY name`
    );
    res.json(result.rows);
  } catch (error) { next(error); }
});
