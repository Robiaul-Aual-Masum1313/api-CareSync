import { Router } from "express";
import { configured, database } from "./db/client.js";
import { loadDirectory, preview } from "./directory/repository.js";

export const home = Router();

home.get("/", async (_req, res) => {
  res.json(configured() ? await loadDirectory(await database()) : preview());
});
