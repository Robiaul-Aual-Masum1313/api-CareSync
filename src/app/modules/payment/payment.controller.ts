import type { Handler } from "../../interfaces/http.js";
import * as service from "./payment.service.js";
import type { RequestHandler } from "express";

export const webhook: RequestHandler = async (req, res) => {
  await service.processWebhook(req.body, req.get("stripe-signature") || "");
  res.sendStatus(200);
};

export const startCheckout: Handler = async (req, res) => {
  res.json(await service.startCheckout(res.locals.user.id, req.params.id, Boolean(req.body?.verify)));
};
