import { Router } from "express";
import { createOrder, getCustomerOrder, listCustomerOrders } from "../services/order.service.js";
import type { CreateOrderInput } from "../types/order.js";

export const ordersRouter = Router();

ordersRouter.get("/", async (req, res, next) => {
  try { res.json(await listCustomerOrders(req.user!.id)); }
  catch (error) { next(error); }
});

ordersRouter.get("/:id", async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) { res.status(400).json({ error: "Invalid order id" }); return; }
    res.json(await getCustomerOrder(id, req.user!.id));
  } catch (error) { next(error); }
});

ordersRouter.post("/", async (req, res, next) => {
  try {
    const input = req.body as CreateOrderInput;
    if (!input || typeof input.phone !== "string" || typeof input.location !== "string" || !Array.isArray(input.items)) {
      res.status(400).json({ error: "Invalid order body" }); return;
    }
    const order = await createOrder(req.user!.id, input);
    res.status(201).json(order);
  } catch (error) { next(error); }
});
