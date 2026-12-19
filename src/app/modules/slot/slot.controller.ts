import type { Handler } from "../../interfaces/http.js";
import * as service from "./slot.service.js";
import { ObjectId } from "mongodb";
import { parseSlot } from "./slot.validation.js";

export const list: Handler = async (_req, res) => {
  res.json(await service.list(res.locals.user.id));
};

export const save: Handler = async (req, res) => {
  if (!["POST", "PATCH", "DELETE"].includes(req.method)) return res.sendStatus(405);
  const rawId = typeof req.params.id === "string" ? req.params.id : undefined;
  if (req.method === "POST" ? !!rawId : !rawId || !ObjectId.isValid(rawId)) return res.sendStatus(400);
  const slot = req.method === "DELETE" ? null : parseSlot(req.body);
  if (!slot && req.method !== "DELETE") return res.status(400).json({ error: "Use a future Dhaka date, an end time after the start and a positive whole fee." });
  const result = await service.save(res.locals.user.id, rawId, slot);
  res.status(rawId ? 200 : 201).json(result);
};
