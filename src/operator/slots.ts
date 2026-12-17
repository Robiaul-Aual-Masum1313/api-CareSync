import { Router } from "express";
import { ObjectId } from "mongodb";
import { database } from "../db/client.js";

export function parseSlot(input: Record<string, unknown> | null, now = new Date()) {
  if (!input) return null;
  const { date, from, to, mode, fee } = input;
  if (typeof date !== "string" || !/^\d{4}-\d\d-\d\d$/.test(date) ||
      typeof from !== "string" || typeof to !== "string" ||
      ![from, to].every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) ||
      (mode !== "online" && mode !== "clinic") ||
      typeof fee !== "number" || !Number.isInteger(fee) || fee < 1 || fee > 10000000) return null;
  const start = new Date(date + "T" + from + ":00+06:00");
  const end = new Date(date + "T" + to + ":00+06:00");
  if (!(start > now && end > start) || new Date(+start + 21600000).toISOString().slice(0,10) !== date) return null;
  return { start, end, fee, mode };
}

export const slots = Router();
slots.get("/", async (_req, res) => {
  const doctorId = new ObjectId(res.locals.user.id);
  const db = await database();
  const items = await db.collection("slots").aggregate([
    { $match: { doctorId, active: true, start: { $gt: new Date() } } },
    { $sort: { start: 1 } },
    { $lookup: { from: "appointments", localField: "start", foreignField: "start",
      pipeline: [{ $match: { doctorId, occupied: true } }, { $project: { _id: 1 } }], as: "reserved" } },
    { $project: { start: 1, end: 1, fee: 1, mode: 1, booked: { $gt: [{ $size: "$reserved" }, 0] } } },
  ]).toArray();
  res.json({ items });
});

slots.all(["/", "/:id"], async (req, res) => {
  if (!["POST", "PATCH", "DELETE"].includes(req.method)) return res.sendStatus(405);
  const rawId = typeof req.params.id === "string" ? req.params.id : undefined;
  if (req.method === "POST" ? !!rawId : !rawId || !ObjectId.isValid(rawId)) return res.sendStatus(400);
  const slot = req.method === "DELETE" ? null : parseSlot(req.body);
  if (!slot && req.method !== "DELETE") return res.status(400).json({ error: "Use a future Dhaka date, an end time after the start and a positive whole fee." });
  const doctorId = new ObjectId(res.locals.user.id);
  const db = await database();
  const collection = db.collection("slots");
  const id = rawId ? new ObjectId(rawId) : new ObjectId();
  const error = await db.client.withSession(session => session.withTransaction(async () => {
    // Serialize overlapping writes by taking a write lock on the same profile.
    const profile = await db.collection("specialists").findOneAndUpdate(
      { _id: doctorId, operatorId: doctorId, active: true },
      { $inc: { scheduleVersion: 1 } }, { session },
    );
    if (!profile) return "Submit an active professional profile first.";
    if (rawId) {
      const old = await collection.findOne({ _id: id, doctorId, active: true, start: { $gt: new Date() } }, { session });
      if (!old) return "Slot unavailable.";
      const booked = await db.collection("appointments").findOne({ doctorId, start: old.start, occupied: true }, { session });
      if (booked) return "Booked slots cannot be edited or removed.";
    }
    if (!slot) {
      await collection.deleteOne({ _id: id, doctorId }, { session });
      return null;
    }
    const overlap = await collection.findOne({ doctorId, active: true, _id: { $ne: id },
      start: { $lt: slot.end }, end: { $gt: slot.start } }, { session });
    if (overlap) return "This time overlaps another slot.";
    const fields = { ...slot, doctorId, doctorName: profile.name, clinic: profile.clinic, active: true };
    if (rawId) await collection.updateOne({ _id: id, doctorId }, { $set: fields }, { session });
    else await collection.insertOne({ _id: id, ...fields }, { session });
    return null;
  }));
  if (error) return res.status(409).json({ error });
  return res.status(rawId ? 200 : 201).json({ id });
});

