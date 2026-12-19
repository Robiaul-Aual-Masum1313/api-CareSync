import type { PublicHandler } from "../../interfaces/http.js";
import * as service from "./support.service.js";
import { ticketFields } from "./support.validation.js";

export const create: PublicHandler = async (req, res) => {
  const fields = ticketFields(req.body);
  if (!fields) return res.status(400).json({ error: "Check your name, email, subject and message." });
  res.status(201).json(await service.create(fields));
};
