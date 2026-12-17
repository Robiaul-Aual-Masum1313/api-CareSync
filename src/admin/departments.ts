import { Router } from "express";
import type { Db } from "mongodb";
import { database } from "../db/client.js";
import { samples } from "../directory/samples.js";

export async function departments(db: Db) {
  const settings = db.collection<{ _id: string; names: string[] }>("settings");
  const saved = await settings.findOne({ _id: "departments" });
  if (saved) return saved.names;
  const existing = await db.collection("specialists").distinct("specialty");
  const names = [...new Set([...samples.map(s => s.specialty), ...existing])].sort();
  await settings.updateOne({ _id: "departments" }, { $setOnInsert: { names } }, { upsert: true });
  return names;
}

export const categories = Router();

categories.get("/", async (_req, res) => {
  const db = await database();
  const names = await departments(db);
  const counts = await db.collection("specialists").aggregate([
    { $group: { _id: "$specialty", count: { $sum: 1 } } },
  ]).toArray();
  res.json({ items: names.map(name => ({ name, count: counts.find(c => c._id === name)?.count || 0 })) });
});

categories.post("/", async (req, res) => {
  const { action, name, previous } = req.body || {};
  if (!["add", "rename", "remove"].includes(action) || typeof name !== "string" || !name.trim() || name.length > 80) {
    return res.status(400).json({ error: "Enter a department name of up to 80 characters." });
  }
  const db = await database();
  const names = await departments(db);
  const next = name.trim();
  const old = action === "rename" ? previous : next;
  if (action !== "add" && !names.includes(old)) return res.status(404).json({ error: "Unknown department." });
  if (action !== "remove" && names.some(n => n.toLowerCase() === next.toLowerCase())) {
    return res.status(409).json({ error: "This department already exists." });
  }
  const updated = action === "add" ? [...names, next] :
    action === "remove" ? names.filter(n => n !== old) : names.map(n => n === old ? next : n);
  const changed = await db.client.withSession(session => session.withTransaction(async () => {
    const specialists = db.collection("specialists");
    if (action === "remove" && await specialists.findOne({ specialty: old }, { session })) return false;
    const result = await db.collection<{ _id: string; names: string[] }>("settings")
      .updateOne({ _id: "departments", names }, { $set: { names: updated.sort() } }, { session });
    if (!result.matchedCount) return false;
    if (action === "rename") await specialists.updateMany({ specialty: old }, { $set: { specialty: next, updatedAt: new Date() } }, { session });
    return true;
  }));
  if (!changed) return res.status(409).json({ error: "Department in use or list changed. Refresh and retry." });
  res.json({ names: updated });
});
