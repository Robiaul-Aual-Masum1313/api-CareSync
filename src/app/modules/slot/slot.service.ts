import { HttpError } from "../../errors/http-error.js";
import { database } from "../../../db/client.js";
import { ObjectId } from "mongodb";
import type { Slot } from "./slot.interface.js";

export async function list(userId: string) {
  const doctorId = new ObjectId(userId);
  const db = await database();
  const items = await db.collection("slots").aggregate([
    { $match: { doctorId, active: true, start: { $gt: new Date() } } },
    { $sort: { start: 1 } },
    { $lookup: { from: "appointments", localField: "start", foreignField: "start",
      pipeline: [{ $match: { doctorId, occupied: true } }, { $project: { _id: 1 } }], as: "reserved" } },
    { $project: { start: 1, end: 1, fee: 1, mode: 1, booked: { $gt: [{ $size: "$reserved" }, 0] } } },
  ]).toArray();
  return { items };
}

export async function save(userId: string, rawId: string | undefined, slot: Slot | null) {
  const doctorId = new ObjectId(userId);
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
  if (error) throw new HttpError(409, error);
  return { id };
}
