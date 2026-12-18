import Stripe from "stripe";
import { Router, type RequestHandler } from "express";
import { ObjectId, type Db } from "mongodb";
import { database } from "../db/client.js";

export const checkout = Router();
function client() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  return key?.startsWith("sk_test_") ? new Stripe(key, { timeout: 8000, maxNetworkRetries: 1 }) : null;
}

type Session = Stripe.Checkout.Session;
export function validPayment(s: Session, fee: number) {
  return !s.livemode && s.mode === "payment" && s.status === "complete" &&
    s.payment_status === "paid" && typeof s.payment_intent === "string" &&
    s.currency === "bdt" && Number.isSafeInteger(fee) && fee > 0 && s.amount_total === fee * 100;
}

// Both the signed webhook and the authenticated return path may arrive multiple times.
export async function reconcile(db: Db, s: Session) {
  const id = s.metadata?.appointment;
  if (!id || !ObjectId.isValid(id) || s.metadata?.app !== "caresync") return false;
  const appointments = db.collection("appointments");
  const match = { _id: new ObjectId(id), stripeSession: s.id };
  if (s.status === "expired") {
    await appointments.updateOne({ ...match, paymentStatus: "Unpaid" }, { $unset: { stripeSession: "" } });
    return false;
  }
  return db.client.withSession(session => session.withTransaction(async () => {
    const visit = await appointments.findOne(match, { session });
    if (!visit || !validPayment(s, visit.fee)) return false;
    if (visit.paymentStatus === "Paid") return true;
    if (visit.status === "Cancelled") throw Error("Cancelled checkout");
    await appointments.updateOne(match, { $set: {
      paymentStatus: "Paid", status: visit.status === "Pending" ? "Confirmed" : visit.status,
    } }, { session });
    await db.collection("payments").insertOne({
      _id: visit._id, appointmentId: visit._id, patientId: visit.patientId, transactionId: s.payment_intent,
      amount: visit.fee, currency: "BDT", status: "Paid", createdAt: new Date(),
    }, { session });
    return true;
  }));
}

export const webhook: RequestHandler = async (req, res) => {
  const stripe = client();
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!stripe || !secret) return res.sendStatus(503);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.get("stripe-signature") || "", secret);
  } catch { return res.sendStatus(400); }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.expired") {
    const s = event.data.object;
    if (!s.livemode && s.metadata?.app === "caresync") await reconcile(await database(), s);
  }
  res.sendStatus(200);
};

checkout.post("/:id/checkout", async (req, res) => {
  const stripe = client();
  if (!stripe) return res.status(503).json({ error: "Stripe test checkout is not configured yet." });
  if (!ObjectId.isValid(req.params.id)) return res.sendStatus(400);
  const db = await database();
  const visits = db.collection("appointments");
  const match = { _id: new ObjectId(req.params.id), patientId: new ObjectId(res.locals.user.id) };
  const visit = await visits.findOne(match);
  if (!visit) return res.sendStatus(404);
  if (visit.paymentStatus === "Paid") return res.json({ paid: true });
  if (visit.stripeSession) {
    const s = await stripe.checkout.sessions.retrieve(visit.stripeSession);
    if (s.status === "open" && !req.body?.verify) return res.json({ url: s.url });
    const paid = await reconcile(db, s);
    if (paid || req.body?.verify) return res.json({ paid });
    if (s.status !== "expired") return res.status(409).json({ error: "Payment verification pending." });
  }
  if (req.body?.verify) return res.json({ paid: false });
  if (visit.status !== "Pending" || visit.start <= new Date()) {
    return res.status(409).json({ error: "This appointment is no longer payable." });
  }
  const dashboard = (process.env.CLIENT_ORIGIN || "http://localhost:3000").replace(/\/$/, "") + "/dashboard/patient";
  const s = await stripe.checkout.sessions.create({
    mode: "payment", adaptive_pricing: { enabled: false }, allowed_payment_method_types: ["card"],
    metadata: { app: "caresync", appointment: req.params.id },
    line_items: [{ quantity: 1, price_data: {
      currency: "bdt", unit_amount: visit.fee * 100, product_data: { name: "CareSync appointment" },
    } }],
    success_url: dashboard + "?tab=payments&verify=" + req.params.id,
    cancel_url: dashboard + "?tab=appointments&checkout=cancelled",
    expires_at: Math.floor(Date.now() / 1000) + 2100,
  });
  // Only expose the session that wins the race against cancellation and other tabs.
  const saved = await visits.updateOne({ ...match, status: "Pending", start: { $gt: new Date() },
    paymentStatus: "Unpaid", stripeSession: { $exists: false } }, { $set: { stripeSession: s.id } });
  if (!saved.modifiedCount) {
    await stripe.checkout.sessions.expire(s.id);
    return res.status(409).json({ error: "Booking changed. Refresh and retry." });
  }
  res.json({ url: s.url });
});

export async function closeCheckout(db: Db, id: ObjectId, patientId: ObjectId) {
  const visit = await db.collection("appointments").findOne({ _id: id, patientId, paymentStatus: "Unpaid" });
  if (!visit?.stripeSession) return;
  const stripe = client();
  if (!stripe) return;
  const s = await stripe.checkout.sessions.retrieve(visit.stripeSession);
  await reconcile(db, s.status === "open" ? await stripe.checkout.sessions.expire(s.id) : s);
}
