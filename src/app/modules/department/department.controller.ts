import type { Handler } from "../../interfaces/http.js";
import * as service from "./department.service.js";
import { departmentChange } from "./department.validation.js";

export const list: Handler = async (_req, res) => {
  res.json(await service.list());
};

export const change: Handler = async (req, res) => {
  const input = departmentChange(req.body);
  if (!input) return res.status(400).json({ error: "Enter a department name of up to 80 characters." });
  res.json(await service.change(input));
};
