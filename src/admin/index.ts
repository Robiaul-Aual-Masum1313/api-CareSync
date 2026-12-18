import { ObjectId } from "mongodb";
import { Router } from "express";
import { database } from "../db/client.js";
import { actions } from "./actions.js";
import { categories } from "./departments.js";

export const admin = Router();
admin.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
admin.use(actions);
admin.use("/departments", categories);

admin.get("/overview", async (_req, res) => {
  const db = await database();
  const [users, pending, verified, stats] = await Promise.all([
    db.collection("user").countDocuments(),
    db.collection("specialists").countDocuments({ operatorId: { $exists: true }, reviewStatus: "Pending", active: true }),
    db.collection("specialists").countDocuments({ operatorId: { $exists: true }, verified: true, active: true }),
    db.collection("appointments").aggregate([
      { $match: { status: { $ne: "Cancelled" } } },
      { $facet: {
        totals: [{ $group: {
          _id: null,
          revenue: { $sum: { $cond: [{ $eq: ["$paymentStatus", "Paid"] }, "$fee", 0] } },
          active: { $sum: { $cond: [{ $and: [{ $in: ["$status", ["Pending","Confirmed","In-Progress"]] }, { $gt: ["$end", "$$NOW"] }] }, 1, 0] } },
        } }],
        specialties: [{ $group: { _id: "$specialty", count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }, { $limit: 5 }],
        months: [
          { $match: { paymentStatus: "Paid" } },
          { $group: { _id: { $dateToString: { date: "$start", format: "%Y-%m", timezone: "Asia/Dhaka" } }, amount: { $sum: "$fee" } } },
          { $sort: { _id: -1 } }, { $limit: 12 },
        ],
      } },
    ]).toArray(),
  ]);
  const { totals, specialties, months } = stats[0];
  res.json({ users, pending, verified, active: totals[0]?.active || 0, revenue: totals[0]?.revenue || 0, specialties, months });
});

const views = {
  users: ["user", "name email role suspended createdAt"],
  doctors: ["specialists", "name specialty clinic city qualifications registration fee conditions bio reviewStatus reviewReason active verified updatedAt hasCredential"],
  appointments: ["appointments", "patientId doctorName start clinic city mode fee status paymentStatus specialty demo"],
  payments: ["payments", "appointmentId transactionId createdAt status amount currency patientId"],
} as const;

admin.get("/:view", async (req, res) => {
  if (!Object.hasOwn(views, req.params.view)) return res.sendStatus(404);
  const view = req.params.view as keyof typeof views;
  const [collection, fields] = views[view];
  const page = Number(req.query.page || 1);
  if (!Number.isInteger(page) || page < 1 || page > 100000) return res.status(400).json({ error: "Invalid page." });
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const filter: Record<string, unknown> = view === "doctors" ? { operatorId: { $exists: true } } : {};
  if (q) {
    const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const matches: Record<string, unknown>[] = fields.split(" ").map(name => ({ [name]: pattern }));
    if (ObjectId.isValid(q)) {
      for (const field of ["_id", "patientId", "appointmentId"]) {
        if (field === "_id" || fields.split(" ").includes(field)) matches.push({ [field]: new ObjectId(q) });
      }
    }
    filter.$or = matches;
  }
  const items = (await database()).collection(collection);
  const projection = Object.fromEntries(fields.split(" ").map(name => [name, 1]));
  const [total, rows] = await Promise.all([
    items.countDocuments(filter),
    items.find(filter, { projection }).sort(view === "doctors" ? { updatedAt: -1 } : { _id: -1 }).skip((page-1)*10).limit(10).toArray(),
  ]);
  res.json({ items: rows, total, page });
});
