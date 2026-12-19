import type { Handler } from "../../interfaces/http.js";
import * as service from "./visit.service.js";
import { ObjectId } from "mongodb";
import { visitChange } from "./visit.validation.js";

export const list: Handler = async (_req, res) => {
  res.json(await service.list(res.locals.user.id));
};

export const update: Handler = async (req, res) => {
  const change = visitChange(req.body);
  if (!ObjectId.isValid(req.params.id) || !change) return res.status(400).json({ error: "Check the action and consultation notes." });
  res.json(await service.update(res.locals.user.id, req.params.id, change));
};
