import type { RequestHandler } from "express";
import { save } from "./avatar.service.js";

export const upload: RequestHandler = async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!Buffer.isBuffer(req.body)) return res.status(415).json({ error: "Choose a JPG, PNG or WebP photo." });
  res.json(await save(req.body, req.headers["content-type"] || ""));
};
