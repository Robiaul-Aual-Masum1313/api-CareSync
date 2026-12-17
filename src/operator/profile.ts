import { Router } from "express";
import { ObjectId } from "mongodb";
import { database } from "../db/client.js";

export const operator = Router();
operator.get("/profile", async (_req, res) => {
  const operatorId = new ObjectId(res.locals.user.id);
  const profile = await (await database()).collection("specialists").findOne(
    { _id: operatorId, operatorId },
    { projection: { name: 1, specialty: 1, city: 1, clinic: 1, qualifications: 1, registration: 1,
      bio: 1, fee: 1, verified: 1, active: 1, reviewStatus: 1 } },
  );
  res.json({ profile });
});

operator.put("/profile", async (req, res) => {
  const { id, name } = res.locals.user;
  const operatorId = new ObjectId(id);
  const fields: Record<string, string> = {};
  for (const key of ["specialty", "city", "clinic", "qualifications", "registration", "bio"]) {
    const value = req.body?.[key];
    if (typeof value !== "string" || !value.trim() || value.length > (key === "bio" ? 800 : 120)) {
      return res.status(400).json({ error: "Check the " + key + " field." });
    }
    fields[key] = value.trim();
  }
  const fee = req.body.fee;
  if (!Number.isInteger(fee) || fee < 1 || fee > 10000000) return res.status(400).json({ error: "Enter a positive whole fee." });
  await (await database()).collection("specialists").updateOne({ _id: operatorId, operatorId }, {
    $set: { ...fields, name, fee, verified: false, reviewStatus: "Pending", updatedAt: new Date() },
    $setOnInsert: { active: true, rating: 0, createdAt: new Date() },
  }, { upsert: true });
  res.json({ reviewStatus: "Pending" });
});
