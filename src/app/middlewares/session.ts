import type { SessionUser } from "../interfaces/http.js";
import type { RequestHandler } from "express";
import { ObjectId } from "mongodb";
import { database } from "../../db/client.js";
import { getAuth } from "../modules/auth/auth.service.js";

export function requireUser(...roles: SessionUser["role"][]): RequestHandler {
  return async (req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    const result = token && await (await getAuth()).api.verifyJWT({ body: { token } });
    const payload = result && result.payload;
    if (!payload || typeof payload.sid !== "string" || !ObjectId.isValid(payload.sid) || !ObjectId.isValid(payload.sub)) {
      res.status(401).json({ error: "Please sign in." });
      return;
    }
    const db = await database();
    const id = new ObjectId(payload.sub);
    const [session, user] = await Promise.all([
      db.collection("session").findOne({ _id: new ObjectId(payload.sid), userId: id, expiresAt: { $gt: new Date() } }),
      db.collection("user").findOne({ _id: id }),
    ]);
    if (!session || !user) {
      res.status(401).json({ error: "Session expired." });
      return;
    }
    if (user.suspended || (roles.length && !roles.includes(user.role))) {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    const { name, email, image, role } = user;
    res.locals.user = { id: payload.sub, name, email, image, role };
    next();
  };
}
