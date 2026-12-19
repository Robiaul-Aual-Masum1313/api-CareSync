import type { Handler } from "../../interfaces/http.js";
import * as service from "./admin.service.js";
import { ObjectId } from "mongodb";
import { accountChange, reviewInput } from "./admin.validation.js";

export const updateUser: Handler = async (req, res) => {
  const change = accountChange(req.body);
  if (!change || !ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid account change." });
  res.json(await service.updateUser(res.locals.user.id, req.params.id, change));
};

export const credential: Handler = async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.sendStatus(400);
  res.json(await service.credential(req.params.id));
};

export const review: Handler = async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid review." });
  res.json(await service.review(res.locals.user.id, req.params.id, reviewInput(req.body)));
};

export const list: Handler = async (req, res) => {
  const page = Number(req.query.page || 1);
  if (!Number.isInteger(page) || page < 1 || page > 100000) return res.status(400).json({ error: "Invalid page." });
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  res.json(await service.list(req.params.view, page, q));
};
