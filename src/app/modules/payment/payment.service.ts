import { HttpError } from "../../errors/http-error.js";
import { database } from "../../../db/client.js";
import Stripe from "stripe";
import { ObjectId, type Db } from "mongodb";
import { origin } from "../../config/env.js";
import { validPayment } from "./payment.validation.js";

function client() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  return key?.startsWith("sk_test_") ? new Stripe(key, { timeout: 8000, maxNetworkRetries: 1 }) : null;
}

type Session = Stripe.Checkout.Session;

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

export async function processWebhook(payload: Buffer, signature: string) {
  const stripe = client();
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!stripe || !secret) throw new HttpError(503);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, secret);
  } catch { throw new HttpError(400); }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.expired") {
    const s = event.data.object;
    if (!s.livemode && s.metadata?.app === "caresync") await reconcile(await database(), s);
  }
}

export async function startCheckout(userId: string, id: string, verify: boolean) {
  const stripe = client();
  if (!stripe) throw new HttpError(503, "Stripe test checkout is not configured yet.");
  if (!ObjectId.isValid(id)) throw new HttpError(400);
  const db = await database();
  const visits = db.collection("appointments");
  const match = { _id: new ObjectId(id), patientId: new ObjectId(userId) };
  const visit = await visits.findOne(match);
  if (!visit) throw new HttpError(404);
  if (visit.paymentStatus === "Paid") return { paid: true };
  if (visit.stripeSession) {
    const s = await stripe.checkout.sessions.retrieve(visit.stripeSession);
    if (s.status === "open" && !verify) return { url: s.url };
    const paid = await reconcile(db, s);
    if (paid || verify) return { paid };
    if (s.status !== "expired") throw new HttpError(409, "Payment verification pending.");
  }
  if (verify) return { paid: false };
  if (visit.status !== "Pending" || visit.start <= new Date()) {
    throw new HttpError(409, "This appointment is no longer payable.");
  }
  const dashboard = origin.replace(/\/$/, "") + "/dashboard/patient";
  const s = await stripe.checkout.sessions.create({
    mode: "payment", adaptive_pricing: { enabled: false }, allowed_payment_method_types: ["card"],
    metadata: { app: "caresync", appointment: id },
    line_items: [{ quantity: 1, price_data: {
      currency: "bdt", unit_amount: visit.fee * 100, product_data: { name: "CareSync appointment" },
    } }],
    success_url: dashboard + "?tab=payments&verify=" + id,
    cancel_url: dashboard + "?tab=appointments&checkout=cancelled",
    expires_at: Math.floor(Date.now() / 1000) + 2100,
  });
  // Only expose the session that wins the race against cancellation and other tabs.
  const saved = await visits.updateOne({ ...match, status: "Pending", start: { $gt: new Date() },
    paymentStatus: "Unpaid", stripeSession: { $exists: false } }, { $set: { stripeSession: s.id } });
  if (!saved.modifiedCount) {
    await stripe.checkout.sessions.expire(s.id);
    throw new HttpError(409, "Booking changed. Refresh and retry.");
  }
  return { url: s.url };
}

export async function closeCheckout(db: Db, id: ObjectId, patientId: ObjectId) {
  const visit = await db.collection("appointments").findOne({ _id: id, patientId, paymentStatus: "Unpaid" });
  if (!visit?.stripeSession) return;
  const stripe = client();
  if (!stripe) return;
  const s = await stripe.checkout.sessions.retrieve(visit.stripeSession);
  await reconcile(db, s.status === "open" ? await stripe.checkout.sessions.expire(s.id) : s);
}
