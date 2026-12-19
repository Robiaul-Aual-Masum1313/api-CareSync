import cors from "cors";
import express from "express";
import { origin } from "./app/config/env.js";
import { handleError } from "./app/middlewares/errors.js";
import { registerRoutes } from "./app/routes/index.js";

const app = express();
app.disable("x-powered-by");
app.use(cors({ origin }));
registerRoutes(app);

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});
app.use(handleError);

export default app;
