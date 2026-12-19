import { database } from "../../../db/client.js";
import { ObjectId } from "mongodb";

export async function earnings(userId: string) {
  const doctorId = new ObjectId(userId);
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
  return { ...totals, monthly: result.monthly };
}

export async function overview() {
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
  return { users, pending, verified, active: totals[0]?.active || 0, revenue: totals[0]?.revenue || 0, specialties, months };
}
