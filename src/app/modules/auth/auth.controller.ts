import type { RequestHandler } from "express";
import { toNodeHandler } from "better-auth/node";
import { configured, getAuth, googleEnabled } from "./auth.service.js";

export const auth: RequestHandler = async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  if (req.path === "/api/auth/config") {
    res.json({ googleEnabled, configured: configured() });
    return;
  }
  if (!configured()) {
    res.status(503).json({ message: "Sign-in is temporarily unavailable." });
    return;
  }
  await toNodeHandler(await getAuth())(req, res);
};
