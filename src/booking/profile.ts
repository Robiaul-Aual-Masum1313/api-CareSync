import { Router } from "express";
import { database } from "../db/client.js";
import { schedule } from "./schedule.js";

export const profiles = Router();

profiles.get("/:id", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const result = await schedule(await database(), req.params.id);
  if (!result) return res.status(404).json({ error: "Specialist unavailable." });
  return res.json(result);
});
