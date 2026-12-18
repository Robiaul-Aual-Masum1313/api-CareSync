import { invoice, type InvoicePayment, type InvoiceVisit } from "./invoice.js";
import { Router } from "express";
import { ObjectId } from "mongodb";
import { database } from "./db/client.js";

export const patient = Router();
type Patient = { name: string; phone?: string; bio?: string; saved?: ObjectId[]; updatedAt: Date };

export function profileFields(body: unknown) {
  if (!body || typeof body !== "object") return null;
  const { name, phone, bio } = body as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim() || name.length > 80 ||
      typeof phone !== "string" || phone.length > 24 ||
      typeof bio !== "string" || bio.length > 500) return null;
  const number = phone.replace(/[ ()-]/g, "");
  if (phone.trim() && !/^\+?\d{7,15}$/.test(number)) return null;
  return { name: name.trim(), phone: number, bio: bio.trim() };
}

patient.use((_req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

patient.get("/", async (_req, res) => {
  const db = await database();
  const account = await db.collection<Patient>("user").findOne(
    { _id: new ObjectId(res.locals.user.id) },
    { projection: { name: 1, email: 1, phone: 1, bio: 1, saved: 1, _id: 0 } },
  );
  if (!account) return res.sendStatus(401);
  const { saved = [], ...profile } = account;
  const specialists = await db.collection("specialists").find(
    { _id: { $in: saved }, active: true, verified: true },
    { projection: { name: 1, specialty: 1, city: 1, clinic: 1, fee: 1, demo: 1, rating: 1 } },
  ).sort({ name: 1 }).toArray();
  res.json({ profile, specialists });
});

patient.patch("/profile", async (req, res) => {
  const fields = profileFields(req.body);
  if (!fields) return res.status(400).json({ error: "Enter a name, a valid phone number (7–15 digits) or leave the phone blank, and a bio up to 500 characters." });
  const users = (await database()).collection<Patient>("user");
  await users.updateOne({ _id: new ObjectId(res.locals.user.id) }, { $set: { ...fields, updatedAt: new Date() } });
  res.json(fields);
});

patient.route("/saved/:id")
  .all((req, res, next) => {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid specialist." });
    next();
  })
  .put(async (req, res) => {
    const db = await database();
    const id = new ObjectId(req.params.id);
    const doctor = await db.collection("specialists").findOne({ _id: id, active: true, verified: true }, { projection: { _id: 1 } });
    if (!doctor) return res.status(404).json({ error: "Specialist unavailable." });
    await db.collection<Patient>("user").updateOne(
      { _id: new ObjectId(res.locals.user.id) }, { $addToSet: { saved: id } },
    );
    res.json({ saved: true });
  })
  .delete(async (req, res) => {
    await (await database()).collection<Patient>("user").updateOne(
      { _id: new ObjectId(res.locals.user.id) }, { $pull: { saved: new ObjectId(req.params.id) } },
    );
    res.json({ saved: false });
  });

patient.get("/payments", async (_req, res) => {
  const items = await (await database()).collection("payments").find(
    { patientId: new ObjectId(res.locals.user.id) },
    { projection: { appointmentId: 1, transactionId: 1, status: 1, amount: 1, currency: 1, createdAt: 1 } },
  ).sort({ createdAt: -1 }).toArray();
  res.json({ items });
});

patient.get("/payments/:id/receipt", async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.sendStatus(404);
  const db = await database();
  const patientId = new ObjectId(res.locals.user.id);
  const payment = await db.collection<InvoicePayment>("payments").findOne({
    _id: new ObjectId(req.params.id), patientId, status: "Paid",
  });
  if (!payment) return res.status(404).json({ error: "Invoice unavailable." });
  const visit = await db.collection<InvoiceVisit>("appointments").findOne({
    _id: payment.appointmentId, patientId, paymentStatus: "Paid",
  }, { projection: { doctorId: 1, doctorRegistration: 1, doctorName: 1, specialty: 1,
    clinic: 1, city: 1, mode: 1, start: 1, end: 1, demo: 1 } });
  if (!visit) return res.status(404).json({ error: "Invoice unavailable." });
  if (!visit.demo && !visit.doctorRegistration) {
    const profile = await db.collection("specialists").findOne({ _id: visit.doctorId }, { projection: { registration: 1 } });
    visit.doctorRegistration = profile?.registration;
  }
  const pdf = await invoice(payment, visit, res.locals.user.name);
  res.attachment("CareSync-" + payment._id + ".pdf").type("application/pdf").send(pdf);
});
