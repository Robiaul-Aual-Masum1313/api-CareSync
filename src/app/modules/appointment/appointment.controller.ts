import type { Handler } from "../../interfaces/http.js";
import * as service from "./appointment.service.js";
import { ObjectId } from "mongodb";
import { bookingInput } from "./appointment.validation.js";

export const list: Handler = async (_req, res) => {
  res.json(await service.list(res.locals.user.id));
};

export const book: Handler = async (req, res) => {
  const input = bookingInput(req.body);
  if (!input) return res.status(400).json({ error: "Choose a slot and enter a reason for your visit." });
  res.status(201).json(await service.book(res.locals.user.id, input));
};

export const cancel: Handler = async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid appointment." });
  res.json(await service.cancel(res.locals.user.id, req.params.id));
};

export const rate: Handler = async (req, res) => {
  const rating = req.body?.rating;
  if (!ObjectId.isValid(req.params.id) || typeof rating !== "number" || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: "Choose a rating from 1 to 5." });
  }
  res.json(await service.rate(res.locals.user.id, req.params.id, rating));
};
