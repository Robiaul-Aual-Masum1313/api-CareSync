import express from "express";
import { home } from "./home.js";
import cors from "cors";

const app = express();
app.disable("x-powered-by");
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:3000" }));
app.use(express.json());
app.use("/api/home", home);

app.get("/api/health", (_req, res) => {
  res.json({ service: "CareSync API", status: "ok" });
});

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

export default app;

