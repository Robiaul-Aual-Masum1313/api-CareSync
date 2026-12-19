import type { Handler } from "../../interfaces/http.js";
import * as service from "./analytics.service.js";

export const earnings: Handler = async (_req, res) => {
  res.json(await service.earnings(res.locals.user.id));
};

export const overview: Handler = async (_req, res) => {
  res.json(await service.overview());
};
