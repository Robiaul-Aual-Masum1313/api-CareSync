import type { Handler } from "../../interfaces/http.js";
import * as service from "./assistant.service.js";
import { questions } from "./assistant.validation.js";

export const respond: Handler = async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const queries = questions(req.body?.questions);
  if (!queries || req.body?.demo !== true) return res.status(400).json({ error: "Use a fictional example without contact details, links or ID numbers." });
  res.json(await service.respond(res.locals.user.id, queries));
};
