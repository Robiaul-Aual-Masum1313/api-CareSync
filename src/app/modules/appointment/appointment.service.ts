import { HttpError } from "../../errors/http-error.js";
import { database } from "../../../db/client.js";
import { MongoServerError, ObjectId, type Db } from "mongodb";
import { closeCheckout } from "../payment/payment.service.js";
import { schedule } from "../doctor/doctor.schedule.js";
import type { bookingInput } from "./appointment.validation.js";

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

export async function list(userId: string) {
  const collection = await records(await database());
  const items = await collection.find({ patientId: new ObjectId(userId) },
    { projection: { doctorId: 1, doctorName: 1, specialty: 1, clinic: 1, city: 1, start: 1, end: 1,
      mode: 1, fee: 1, status: 1, paymentStatus: 1, demo: 1, symptoms: 1, prescription: 1, consultationNotes: 1, rating: 1 } }).sort({ start: -1 }).toArray();
  return { items };
}

export async function book(userId: string, input: NonNullable<ReturnType<typeof bookingInput>>) {
  const db = await database();
  const collection = await records(db);
  const result = await schedule(db, input.doctorId);
  if (!result) throw new HttpError(404, "Specialist unavailable.");
  const { doctor, slots } = result;
  const slot = slots.find(s => s.start.getTime() === input.start.getTime() && s.mode === input.mode);
  const conflict = () => { throw new HttpError(409, "That time is no longer available. Choose another slot."); };
  if (!slot || slot.start <= new Date()) return conflict();
  try {
    // The unique occupied-slot index arbitrates concurrent requests after the availability check.
    const record = {
      ...slot, doctorId: doctor._id, doctorName: doctor.name, specialty: doctor.specialty,
      clinic: doctor.clinic, city: doctor.city, demo: Boolean(doctor.demo),
      patientId: new ObjectId(userId), symptoms: input.symptoms,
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
    return { id: inserted.insertedId, status: "Pending", paymentStatus: "Unpaid" };
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) return conflict();
    throw error;
  }
}

export async function cancel(userId: string, id: string) {
  const collection = await records(await database());
  await closeCheckout(await database(), new ObjectId(id), new ObjectId(userId));
  const result = await collection.updateOne({
    _id: new ObjectId(id), patientId: new ObjectId(userId),
    status: "Pending", paymentStatus: "Unpaid", stripeSession: { $exists: false }, start: { $gt: new Date() },
  }, { $set: { status: "Cancelled", occupied: false, cancelledAt: new Date() } });
  if (!result.modifiedCount) throw new HttpError(409, "This appointment cannot be cancelled.");
  return { status: "Cancelled" };
}

export async function rate(userId: string, id: string, rating: number) {
  const db = await database();
  const visit = await db.collection("appointments").findOneAndUpdate({
    _id: new ObjectId(id), patientId: new ObjectId(userId),
    status: "Completed", rating: { $exists: false },
  }, { $set: { rating } });
  if (!visit) throw new HttpError(409, "This appointment cannot be rated.");
  const [summary] = await db.collection("appointments").aggregate([
    { $match: { doctorId: visit.doctorId, status: "Completed" } },
    { $group: { _id: null, average: { $avg: "$rating" } } },
  ]).toArray();
  await db.collection("specialists").updateOne({ _id: visit.doctorId }, { $set: { rating: Math.round(summary.average * 10) / 10 } });
  return { rating };
}
