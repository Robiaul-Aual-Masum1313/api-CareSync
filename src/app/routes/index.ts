import express, { type Express } from "express";
import { configured, database } from "../../db/client.js";
import { privateCache } from "../middlewares/private-cache.js";
import { requireUser } from "../middlewares/session.js";
import { auth } from "../modules/auth/auth.controller.js";
import { avatars } from "../modules/avatar/avatar.route.js";
import { home, doctors } from "../modules/doctor/doctor.route.js";
import { support } from "../modules/support/support.route.js";
import { patient } from "../modules/patient/patient.route.js";
import { assistant } from "../modules/assistant/assistant.route.js";
import { admin } from "../modules/admin/admin.route.js";
import { appointments } from "../modules/appointment/appointment.route.js";
import { webhook } from "../modules/payment/payment.controller.js";
import { slots } from "../modules/slot/slot.route.js";
import { visits } from "../modules/visit/visit.route.js";
import { analytics } from "../modules/analytics/analytics.route.js";
import { operator } from "../modules/operator/operator.route.js";

export function registerRoutes(app: Express) {
  // Better Auth handles its own body. Avatar bytes and signed Stripe payloads must stay raw.
  app.all("/api/auth/*path", auth);
  app.use("/api/profile/avatar", avatars);
  app.post("/api/payments/webhook", express.raw({ type: "application/json" }), webhook);
  app.put("/api/operator/profile", requireUser("operator"), express.json({ limit: "3mb" }));
  app.use(express.json());

  app.use("/api/home", home);
  app.use("/api/doctors", doctors);
  app.use("/api/support", support);

  app.use("/api/patient/assistant", requireUser("patient"), assistant);
  app.use("/api/patient", requireUser("patient"), patient);
  app.use("/api/admin", requireUser("admin"), admin);
  app.use("/api/appointments", requireUser("patient"), appointments);

  app.use(["/api/operator", "/api/slots", "/api/analytics/operator"], requireUser("operator"), privateCache);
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
}
