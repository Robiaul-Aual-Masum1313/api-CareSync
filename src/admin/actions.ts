import { Router } from "express";
import { ObjectId } from "mongodb";
import { adminEmail } from "../auth/accounts.js";
import { database } from "../db/client.js";

export const actions = Router();

export function accountChange(body: Record<string, unknown>) {
  if (typeof body?.suspended === "boolean") return { suspended: body.suspended };
  if (typeof body?.role === "string" && ["patient", "operator", "admin"].includes(body.role)) return { role: body.role };
  return null;
}

actions.patch("/users/:id", async (req, res) => {
  const change = accountChange(req.body);
  if (!change || !ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid account change." });
  const _id = new ObjectId(req.params.id);
  if (_id.equals(res.locals.user.id)) return res.status(403).json({ error: "You cannot modify your own access." });
  const db = await database();
  const changed = await db.client.withSession(session => session.withTransaction(async () => {
    const user = await db.collection("user").findOneAndUpdate({ _id, email: { $ne: adminEmail } },
      { $set: { ...change, updatedAt: new Date() } }, { session, returnDocument: "after" });
    if (!user) return false;
    const active = user.role === "operator" && !user.suspended;
    await db.collection("specialists").updateOne({ _id, operatorId: _id },
      { $set: { active, ...(change.role && { verified: false, reviewStatus: "Pending" }) } }, { session });
    await db.collection("session").deleteMany({ userId: _id }, { session });
    return true;
  }));
  if (!changed) return res.status(403).json({ error: "Reserved or missing account." });
  res.json({ changed });
});

actions.get("/doctors/:id/credential", async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.sendStatus(400);
  const doc = await (await database()).collection("specialists").findOne({
    _id: new ObjectId(req.params.id), operatorId: new ObjectId(req.params.id),
  }, { projection: { credential: 1, updatedAt: 1 } });
  if (!doc?.credential) return res.status(404).json({ error: "No document submitted." });
  res.json({ image: doc.credential, updatedAt: doc.updatedAt });
});

actions.patch("/doctors/:id", async (req, res) => {
  const { action, reason, updatedAt } = req.body || {};
  if (!ObjectId.isValid(req.params.id) || !["approve", "reject", "revoke"].includes(action) ||
      typeof updatedAt !== "string" || !Number.isFinite(Date.parse(updatedAt))) {
    return res.status(400).json({ error: "Invalid review." });
  }
  if (action === "reject" && (typeof reason !== "string" || !reason.trim() || reason.length > 500)) {
    return res.status(400).json({ error: "Enter a rejection reason." });
  }
  const _id = new ObjectId(req.params.id);
  const approve = action === "approve";
  const result = await (await database()).collection("specialists").updateOne({
    _id, operatorId: _id, active: true, updatedAt: new Date(updatedAt),
    ...(approve && { credential: { $type: "string" } }),
  }, { $set: {
    verified: approve, reviewStatus: approve ? "Approved" : action === "reject" ? "Rejected" : "Pending",
    reviewReason: action === "reject" ? reason.trim() : "", reviewedBy: new ObjectId(res.locals.user.id),
    updatedAt: new Date(),
  } });
  if (!result.modifiedCount) return res.status(409).json({ error: "Application changed, inactive or missing its document. Refresh and review again." });
  res.json({ verified: approve });
});
