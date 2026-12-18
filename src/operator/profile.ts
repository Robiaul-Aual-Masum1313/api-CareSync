import sharp from "sharp";
import { departments } from "../admin/departments.js";
import { Router } from "express";
import { ObjectId } from "mongodb";
import { database } from "../db/client.js";

export const operator = Router();
operator.get("/profile", async (_req, res) => {
  const operatorId = new ObjectId(res.locals.user.id);
  const profile = await (await database()).collection("specialists").findOne(
    { _id: operatorId, operatorId },
    { projection: { name: 1, specialty: 1, city: 1, clinic: 1, qualifications: 1, registration: 1,
      conditions: 1, bio: 1, fee: 1, verified: 1, active: 1, reviewStatus: 1, reviewReason: 1, hasCredential: 1 } },
  );
  res.json({ profile, departments: await departments(await database()) });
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
  const db = await database();
  const names = await departments(db);
  if (!names.includes(fields.specialty)) return res.status(400).json({ error: "Select a listed department." });
  const conditions = req.body.conditions ?? "";
  if (typeof conditions !== "string" || conditions.length > 300) {
    return res.status(400).json({ error: "List conditions in up to 300 characters." });
  }
  fields.conditions = conditions.trim();
  const credential = req.body.credential;
  if (credential) {
    if (typeof credential !== "string") return res.sendStatus(400);
    try {
      const bytes = Buffer.from(credential, "base64");
      if (bytes.length > 2097152) throw Error();
      const image = sharp(bytes, { limitInputPixels: 25000000 });
      const info = await image.metadata();
      if (!["png","jpeg","webp"].includes(info.format || "")) throw Error();
      fields.credential = (await image.rotate().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 86 }).toBuffer()).toString("base64");
    } catch {
      return res.status(400).json({ error: "Choose a valid credential image up to 2 MB." });
    }
  }
  const fee = req.body.fee;
  if (!Number.isInteger(fee) || fee < 1 || fee > 10000000) return res.status(400).json({ error: "Enter a positive whole fee." });
  await (await database()).collection("specialists").updateOne({ _id: operatorId, operatorId }, {
    $set: { ...fields, ...(fields.credential && { hasCredential: true }), reviewReason: "", name, fee, verified: false, reviewStatus: "Pending", updatedAt: new Date() },
    $setOnInsert: { active: true, rating: 0, createdAt: new Date() },
  }, { upsert: true });
  res.json({ reviewStatus: "Pending" });
});
