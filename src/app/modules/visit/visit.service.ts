import { HttpError } from "../../errors/http-error.js";
import { database } from "../../../db/client.js";
import { ObjectId } from "mongodb";
import type { visitChange } from "./visit.validation.js";

export async function list(userId: string) {
  const doctorId = new ObjectId(userId);
  const db = await database();
  const items = await db.collection("appointments").aggregate([
    { $match: { doctorId, status: { $ne: "Cancelled" } } },
    { $sort: { start: 1 } },
    { $lookup: { from: "user", localField: "patientId", foreignField: "_id",
      pipeline: [{ $project: { name: 1, _id: 0 } }], as: "patient" } },
    { $project: { patientName: { $first: "$patient.name" }, patientId: 1, status: 1, start: 1, end: 1,
      mode: 1, symptoms: 1, attendance: 1, paymentStatus: 1, prescription: 1, consultationNotes: 1, rating: 1 } },
  ]).toArray();
  return { items };
}

export async function update(userId: string, id: string, change: NonNullable<ReturnType<typeof visitChange>>) {
  const doctorId = new ObjectId(userId);
  const result = await (await database()).collection("appointments").updateOne({
    _id: new ObjectId(id), doctorId, status: { $in: change.allowed },
    ...(change.fields.status === "No-show" ? { end: { $lte: new Date() } } : { start: { $lte: new Date() } }),
  }, { $set: change.fields });
  if (!result.modifiedCount) throw new HttpError(409, "Check the appointment time and current status.");
  return change.fields;
}
