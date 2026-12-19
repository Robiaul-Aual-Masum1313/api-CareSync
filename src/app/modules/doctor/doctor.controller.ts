import type { PublicHandler } from "../../interfaces/http.js";
import * as service from "./doctor.service.js";
import { parseSearch } from "./doctor.validation.js";

export const featured: PublicHandler = async (_req, res) => {
  res.json(await service.featured());
};

export const search: PublicHandler = async (req, res) => {
  const parsed = parseSearch(req.query);
  if (!parsed) return res.status(400).json({ error: "Check the fee range, filters and page number." });
  res.json(await service.search(parsed));
};

export const details: PublicHandler = async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(await service.details(req.params.id));
};
