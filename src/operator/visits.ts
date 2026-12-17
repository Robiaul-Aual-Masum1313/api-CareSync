import { Router } from "express";
import { ObjectId } from "mongodb";
import { database } from "../db/client.js";

export const visits = Router();
visits.get("/", async (_req, res) => {
  const doctorId = new ObjectId(res.locals.user.id);
  const db = await database();
  const items = await db.collection("appointments").aggregate([
    { $match: { doctorId, status: { $ne: "Cancelled" } } },
    { $sort: { start: 1 } },
    { $lookup: { from: "user", localField: "patientId", foreignField: "_id",
      pipeline: [{ $project: { name: 1, _id: 0 } }], as: "patient" } },
    { $project: { patientName: { $first: "$patient.name" }, patientId: 1, status: 1, start: 1, end: 1,
      mode: 1, symptoms: 1, attendance: 1, paymentStatus: 1, prescription: 1, consultationNotes: 1, rating: 1 } },
  ]).toArray();
  res.json({ items });
});

export function visitChange(body: Record<string, unknown> | null) {
  if (body?.action === "start" || body?.action === "absent") {
    return {
      allowed: ["Pending", "Confirmed"],
      fields: body.action === "start"
        ? { attendance: "Present", status: "In-Progress" }
        : { attendance: "Absent", status: "No-show" },
    };
  }
  if (body?.action !== "complete") return null;
  const { prescription, consultationNotes } = body;
  if (typeof prescription !== "string" || prescription.length > 4000 ||
      typeof consultationNotes !== "string" || !consultationNotes.trim() || consultationNotes.length > 4000) return null;
  return { allowed: ["In-Progress"], fields: { status: "Completed", prescription: prescription.trim(),
    consultationNotes: consultationNotes.trim(), completedAt: new Date() } };
}

visits.patch("/:id", async (req, res) => {
  const change = visitChange(req.body);
  if (!ObjectId.isValid(req.params.id) || !change) return res.status(400).json({ error: "Check the action and consultation notes." });
  const doctorId = new ObjectId(res.locals.user.id);
  const result = await (await database()).collection("appointments").updateOne({
    _id: new ObjectId(req.params.id), doctorId, status: { $in: change.allowed },
    ...(req.body.action === "absent" ? { end: { $lte: new Date() } } : { start: { $lte: new Date() } }),
  }, { $set: change.fields });
  if (!result.modifiedCount) return res.status(409).json({ error: "Check the appointment time and current status." });
  res.json(change.fields);
});

export const analytics = Router();
analytics.get("/", async (_req, res) => {
  const doctorId = new ObjectId(res.locals.user.id);
  const revenue = { $sum: { $cond: [{ $eq: ["$paymentStatus", "Paid"] }, "$fee", 0] } };
  const [result] = await (await database()).collection("appointments").aggregate([
    { $match: { doctorId, status: { $ne: "Cancelled" } } },
    { $facet: {
      totals: [
        { $group: { _id: "$doctorId", totalAppointments: { $sum: 1 }, totalRevenue: revenue,
          averageRating: { $avg: "$rating" }, completed: { $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] } } } },
        { $project: { _id: 0, totalAppointments: 1, totalRevenue: 1, completed: 1, averageRating: { $round: ["$averageRating", 2] } } },
      ],
      monthly: [
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$start", timezone: "Asia/Dhaka" } },
          volume: { $sum: 1 }, revenue } },
        { $sort: { _id: -1 } },
        { $project: { _id: 0, month: "$_id", volume: 1, revenue: 1 } },
      ],
    } },
  ]).toArray();
  const totals = result.totals[0] || { totalAppointments: 0, totalRevenue: 0, completed: 0, averageRating: null };
  res.json({ ...totals, monthly: result.monthly });
});
