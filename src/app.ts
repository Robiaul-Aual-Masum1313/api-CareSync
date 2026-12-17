import cors from "cors";
import express from "express";
import { configured, database } from "./db/client.js";
import { home } from "./home.js";
import { handleError } from "./middleware/errors.js";

const app = express();
app.disable("x-powered-by");
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:3000" }));
app.use(express.json());
app.use("/api/home", home);

app.get("/api/health", (_req, res) => {
  res.json({ service: "CareSync API", status: "ok" });
});

app.get("/api/ready", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  if (!configured()) {
    res.status(503).json({ database: "unconfigured" });
    return;
  }
  const db = await database();
  await db.command({ ping: 1 });
  res.json({ database: "connected" });
});

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});
app.use(handleError);

export default app;
