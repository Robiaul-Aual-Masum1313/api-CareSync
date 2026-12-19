import { HttpError } from "../../errors/http-error.js";
import { database } from "../../../db/client.js";
import { ObjectId } from "mongodb";
import { departments } from "../department/department.service.js";
import type { practice } from "./operator.validation.js";

export async function profile(userId: string) {
  const operatorId = new ObjectId(userId);
  const profile = await (await database()).collection("specialists").findOne(
    { _id: operatorId, operatorId },
    { projection: { name: 1, specialty: 1, city: 1, clinic: 1, qualifications: 1, registration: 1,
      conditions: 1, bio: 1, fee: 1, verified: 1, active: 1, reviewStatus: 1, reviewReason: 1, hasCredential: 1 } },
  );
  return { profile, departments: await departments(await database()) };
}

export async function submit(userId: string, name: string, input: Awaited<ReturnType<typeof practice>>) {
  const { fields, fee } = input;
  const operatorId = new ObjectId(userId);
  const db = await database();
  const names = await departments(db);
  if (!names.includes(fields.specialty)) throw new HttpError(400, "Select a listed department.");
  await db.collection("specialists").updateOne({ _id: operatorId, operatorId }, {
    $set: { ...fields, ...(fields.credential && { hasCredential: true }), reviewReason: "", name, fee, verified: false, reviewStatus: "Pending", updatedAt: new Date() },
    $setOnInsert: { active: true, rating: 0, createdAt: new Date() },
  }, { upsert: true });
  return { reviewStatus: "Pending" };
}
