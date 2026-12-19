import type { Handler } from "../../interfaces/http.js";
import * as service from "./operator.service.js";
import { practice } from "./operator.validation.js";

export const profile: Handler = async (_req, res) => {
  res.json(await service.profile(res.locals.user.id));
};

export const submit: Handler = async (req, res) => {
  const { id, name } = res.locals.user;
  const input = await practice(req.body);
  res.json(await service.submit(id, name, input));
};
