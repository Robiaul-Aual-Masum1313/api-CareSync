import { checkout, closeCheckout } from "./payments.js";
import { Router } from "express";
import { MongoServerError, ObjectId, type Db } from "mongodb";
import { database } from "../db/client.js";
import { schedule } from "./schedule.js";

export const appointments = Router();

let ready: Promise<unknown> | undefined;
async function records(db: Db) {
  const collection = db.collection("appointments");
  ready ??= collection.createIndexes([
    { key: { doctorId: 1, start: 1 }, unique: true, partialFilterExpression: { occupied: true } },
    { key: { patientId: 1, start: -1 } },
  ]).catch(error => { ready = undefined; throw error; });
  await ready;
  return collection;
}

export function bookingInput(body: Record<string, unknown> | null) {
  if (!body || typeof body.doctorId !== "string" || !ObjectId.isValid(body.doctorId) ||
      typeof body.start !== "string" || !Number.isFinite(Date.parse(body.start)) ||
      !["clinic", "online"].includes(String(body.mode)) || typeof body.mode !== "string" ||
      typeof body.symptoms !== "string" || !body.symptoms.trim() || body.symptoms.length > 1000) return null;
  return { doctorId: body.doctorId, start: new Date(body.start), mode: body.mode, symptoms: body.symptoms.trim() };
}

appointments.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

appointments.use(checkout);

appointments.get("/", async (_req, res) => {
  const collection = await records(await database());
  const items = await collection.find({ patientId: new ObjectId(res.locals.user.id) },
    { projection: { doctorId: 1, doctorName: 1, specialty: 1, clinic: 1, city: 1, start: 1, end: 1,
      mode: 1, fee: 1, status: 1, paymentStatus: 1, demo: 1, symptoms: 1, prescription: 1, consultationNotes: 1, rating: 1 } }).sort({ start: -1 }).toArray();
  res.json({ items });
});

appointments.post("/", async (req, res) => {
  const input = bookingInput(req.body);
  if (!input) return res.status(400).json({ error: "Choose a slot and enter a reason for your visit." });
  const db = await database();
  const collection = await records(db);
  const result = await schedule(db, input.doctorId);
  if (!result) return res.status(404).json({ error: "Specialist unavailable." });
  const { doctor, slots } = result;
  const slot = slots.find(s => s.start.getTime() === input.start.getTime() && s.mode === input.mode);
  const conflict = () => res.status(409).json({ error: "That time is no longer available. Choose another slot." });
  if (!slot || slot.start <= new Date()) return conflict();
  try {
    // The unique occupied-slot index arbitrates concurrent requests after the availability check.
    const record = {
      ...slot, doctorId: doctor._id, doctorName: doctor.name, specialty: doctor.specialty,
      clinic: doctor.clinic, city: doctor.city, demo: Boolean(doctor.demo),
      patientId: new ObjectId(res.locals.user.id), symptoms: input.symptoms,
      status: "Pending", paymentStatus: "Unpaid", occupied: true, createdAt: new Date(),
    };
    const inserted = doctor.demo ? await collection.insertOne(record) :
      await db.client.withSession(session => session.withTransaction(async () => {
        const locked = await db.collection("specialists").findOneAndUpdate(
          { _id: doctor._id, active: true, verified: true },
          { $inc: { scheduleVersion: 1 } }, { session, projection: { registration: 1 } },
        );
        if (!locked) return null;
        const available = await db.collection("slots").findOne({ doctorId: doctor._id, active: true, ...slot }, { session });
        if (!available) return null;
        return collection.insertOne({ ...record, doctorRegistration: locked.registration }, { session });
      }));
    if (!inserted) return conflict();
    return res.status(201).json({ id: inserted.insertedId, status: "Pending", paymentStatus: "Unpaid" });
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) return conflict();
    throw error;
  }
});

appointments.patch("/:id/cancel", async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid appointment." });
  const collection = await records(await database());
  await closeCheckout(await database(), new ObjectId(req.params.id), new ObjectId(res.locals.user.id));
  const result = await collection.updateOne({
    _id: new ObjectId(req.params.id), patientId: new ObjectId(res.locals.user.id),
    status: "Pending", paymentStatus: "Unpaid", stripeSession: { $exists: false }, start: { $gt: new Date() },
  }, { $set: { status: "Cancelled", occupied: false, cancelledAt: new Date() } });
  if (!result.modifiedCount) return res.status(409).json({ error: "This appointment cannot be cancelled." });
  return res.json({ status: "Cancelled" });
});



appointments.patch("/:id/rating", async (req, res) => {
  const rating = req.body?.rating;
  if (!ObjectId.isValid(req.params.id) || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: "Choose a rating from 1 to 5." });
  }
  const db = await database();
  const visit = await db.collection("appointments").findOneAndUpdate({
    _id: new ObjectId(req.params.id), patientId: new ObjectId(res.locals.user.id),
    status: "Completed", rating: { $exists: false },
  }, { $set: { rating } });
  if (!visit) return res.status(409).json({ error: "This appointment cannot be rated." });
  const [summary] = await db.collection("appointments").aggregate([
    { $match: { doctorId: visit.doctorId, status: "Completed" } },
    { $group: { _id: null, average: { $avg: "$rating" } } },
  ]).toArray();
  await db.collection("specialists").findOneAndUpdate({ _id: visit.doctorId }, { $set: { rating: Math.round(summary.average * 10) / 10 } });
  res.json({ rating });
});
