import { HttpError } from "../../errors/http-error.js";
import { database } from "../../../db/client.js";
import type { Db } from "mongodb";
import { samples } from "../doctor/samples.js";
import type { departmentChange } from "./department.validation.js";

export async function departments(db: Db) {
  const settings = db.collection<{ _id: string; names: string[] }>("settings");
  const saved = await settings.findOne({ _id: "departments" });
  if (saved) return saved.names;
  const existing = await db.collection("specialists").distinct("specialty");
  const names = [...new Set([...samples.map(s => s.specialty), ...existing])].sort();
  await settings.updateOne({ _id: "departments" }, { $setOnInsert: { names } }, { upsert: true });
  return names;
}

export async function list() {
  const db = await database();
  const names = await departments(db);
  const counts = await db.collection("specialists").aggregate([
    { $group: { _id: "$specialty", count: { $sum: 1 } } },
  ]).toArray();
  return { items: names.map(name => ({ name, count: counts.find(c => c._id === name)?.count || 0 })) };
}

export async function change(input: NonNullable<ReturnType<typeof departmentChange>>) {
  const { name, action, previous } = input;
  const db = await database();
  const names = await departments(db);
  const next = name.trim();
  const old = action === "rename" ? previous : next;
  if (action !== "add" && !names.includes(old)) throw new HttpError(404, "Unknown department.");
  if (action !== "remove" && names.some(n => n.toLowerCase() === next.toLowerCase())) {
    throw new HttpError(409, "This department already exists.");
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
  if (!changed) throw new HttpError(409, "Department in use or list changed. Refresh and retry.");
  return { names: updated };
}
