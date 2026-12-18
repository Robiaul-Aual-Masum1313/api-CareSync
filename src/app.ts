import { assistant } from "./assistant.js";
import { webhook } from "./booking/payments.js";
import { auth } from "./auth/routes.js";
import { requireUser } from "./auth/session.js";
import { avatars } from "./avatar.js";
import { search } from "./directory/search.js";
import { support } from "./support.js";
import { profiles } from "./booking/profile.js";
import { appointments } from "./booking/appointments.js";
import { patient } from "./patient.js";
import { slots } from "./operator/slots.js";
import { operator } from "./operator/profile.js";
import { visits, analytics } from "./operator/visits.js";
import { admin } from "./admin/index.js";
import cors from "cors";
import express from "express";
import { configured, database } from "./db/client.js";
import { home } from "./home.js";
import { handleError } from "./middleware/errors.js";

const app = express();
app.disable("x-powered-by");
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:3000" }));
app.all("/api/auth/*path", auth);
app.use("/api/profile/avatar", avatars);
app.put("/api/operator/profile", requireUser("operator"), express.json({ limit: "3mb" }));
app.post("/api/payments/webhook", express.raw({ type: "application/json" }), webhook);
app.use(express.json());
app.use("/api/home", home);
app.use("/api/doctors", search, profiles);
app.use("/api/support", support);

app.use("/api/patient/assistant", requireUser("patient"), assistant);
app.use("/api/patient", requireUser("patient"), patient);
app.use("/api/admin", requireUser("admin"), admin);
app.use("/api/appointments", requireUser("patient"), appointments);
app.use(["/api/operator", "/api/slots", "/api/analytics/operator"], requireUser("operator"), (_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
app.use("/api/slots", slots);
app.use("/api/operator/visits", visits);
app.use("/api/analytics/operator", analytics);
app.use("/api/operator", operator);
for (const role of ["admin", "operator", "patient"] as const) {
  app.get("/api/dashboard/" + role, requireUser(role), (_req, res) => {
    res.set("Cache-Control", "no-store").json({ user: res.locals.user });
  });
}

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
