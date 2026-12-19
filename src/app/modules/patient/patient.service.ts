import { HttpError } from "../../errors/http-error.js";
import { database } from "../../../db/client.js";
import { ObjectId } from "mongodb";
import { invoice, type InvoicePayment, type InvoiceVisit } from "../payment/payment.invoice.js";
import type { Patient } from "./patient.interface.js";
import type { profileFields } from "./patient.validation.js";

export async function profile(userId: string) {
  const db = await database();
  const account = await db.collection<Patient>("user").findOne(
    { _id: new ObjectId(userId) },
    { projection: { name: 1, email: 1, phone: 1, bio: 1, saved: 1, _id: 0 } },
  );
  if (!account) throw new HttpError(401);
  const { saved = [], ...profile } = account;
  const specialists = await db.collection("specialists").find(
    { _id: { $in: saved }, active: true, verified: true },
    { projection: { name: 1, specialty: 1, city: 1, clinic: 1, fee: 1, demo: 1, rating: 1 } },
  ).sort({ name: 1 }).toArray();
  return { profile, specialists };
}

export async function edit(userId: string, fields: NonNullable<ReturnType<typeof profileFields>>) {
  const users = (await database()).collection<Patient>("user");
  await users.updateOne({ _id: new ObjectId(userId) }, { $set: { ...fields, updatedAt: new Date() } });
  return fields;
}

export async function save(userId: string, specialistId: string) {
  const db = await database();
  const id = new ObjectId(specialistId);
  const doctor = await db.collection("specialists").findOne({ _id: id, active: true, verified: true }, { projection: { _id: 1 } });
  if (!doctor) throw new HttpError(404, "Specialist unavailable.");
  await db.collection<Patient>("user").updateOne(
    { _id: new ObjectId(userId) }, { $addToSet: { saved: id } },
  );
  return { saved: true };
}

export async function remove(userId: string, id: string) {
  await (await database()).collection<Patient>("user").updateOne(
    { _id: new ObjectId(userId) }, { $pull: { saved: new ObjectId(id) } },
  );
  return { saved: false };
}

export async function payments(userId: string) {
  const items = await (await database()).collection("payments").find(
    { patientId: new ObjectId(userId) },
    { projection: { appointmentId: 1, transactionId: 1, status: 1, amount: 1, currency: 1, createdAt: 1 } },
  ).sort({ createdAt: -1 }).toArray();
  return { items };
}

export async function receipt(userId: string, patientName: string, id: string) {
  const db = await database();
  const patientId = new ObjectId(userId);
  const payment = await db.collection<InvoicePayment>("payments").findOne({
    _id: new ObjectId(id), patientId, status: "Paid",
  });
  if (!payment) throw new HttpError(404, "Invoice unavailable.");
  const visit = await db.collection<InvoiceVisit>("appointments").findOne({
    _id: payment.appointmentId, patientId, paymentStatus: "Paid",
  }, { projection: { doctorId: 1, doctorRegistration: 1, doctorName: 1, specialty: 1,
    clinic: 1, city: 1, mode: 1, start: 1, end: 1, demo: 1 } });
  if (!visit) throw new HttpError(404, "Invoice unavailable.");
  if (!visit.demo && !visit.doctorRegistration) {
    const profile = await db.collection("specialists").findOne({ _id: visit.doctorId }, { projection: { registration: 1 } });
    visit.doctorRegistration = profile?.registration;
  }
  const pdf = await invoice(payment, visit, patientName);
  return { pdf, paymentId: payment._id };
}
