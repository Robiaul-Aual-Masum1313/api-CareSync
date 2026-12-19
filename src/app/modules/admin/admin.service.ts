import { HttpError } from "../../errors/http-error.js";
import { database } from "../../../db/client.js";
import { ObjectId } from "mongodb";
import { adminEmail } from "../../config/env.js";
import type { accountChange, reviewInput } from "./admin.validation.js";

export async function updateUser(userId: string, id: string, change: NonNullable<ReturnType<typeof accountChange>>) {
  const _id = new ObjectId(id);
  if (_id.equals(userId)) throw new HttpError(403, "You cannot modify your own access.");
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
  if (!changed) throw new HttpError(403, "Reserved or missing account.");
  return { changed };
}

export async function credential(id: string) {
  const doc = await (await database()).collection("specialists").findOne({
    _id: new ObjectId(id), operatorId: new ObjectId(id),
  }, { projection: { credential: 1, updatedAt: 1 } });
  if (!doc?.credential) throw new HttpError(404, "No document submitted.");
  return { image: doc.credential, updatedAt: doc.updatedAt };
}

export async function review(userId: string, id: string, input: ReturnType<typeof reviewInput>) {
  const { action, reason, updatedAt } = input;
  const _id = new ObjectId(id);
  const approve = action === "approve";
  const result = await (await database()).collection("specialists").updateOne({
    _id, operatorId: _id, active: true, updatedAt: new Date(updatedAt),
    ...(approve && { credential: { $type: "string" } }),
  }, { $set: {
    verified: approve, reviewStatus: approve ? "Approved" : action === "reject" ? "Rejected" : "Pending",
    reviewReason: action === "reject" ? reason.trim() : "", reviewedBy: new ObjectId(userId),
    updatedAt: new Date(),
  } });
  if (!result.modifiedCount) throw new HttpError(409, "Application changed, inactive or missing its document. Refresh and review again.");
  return { verified: approve };
}

const views = {
  users: ["user", "name email role suspended createdAt"],
  doctors: ["specialists", "name specialty clinic city qualifications registration fee conditions bio reviewStatus reviewReason active verified updatedAt hasCredential"],
  appointments: ["appointments", "patientId doctorName start clinic city mode fee status paymentStatus specialty demo"],
  payments: ["payments", "appointmentId transactionId createdAt status amount currency patientId"],
} as const;

export async function list(name: string, page: number, q: string) {
  if (!Object.hasOwn(views, name)) throw new HttpError(404);
  const view = name as keyof typeof views;
  const [collection, fields] = views[view];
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
  return { items: rows, total, page };
}
