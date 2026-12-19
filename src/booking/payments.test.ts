import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { ObjectId, type Db } from "mongodb";
import Stripe from "stripe";
import app from "../app.js";
import { reconcile } from "../app/modules/payment/payment.service.js";
import { validPayment } from "../app/modules/payment/payment.validation.js";

const session = {
  id: "cs_test_sample", mode: "payment", payment_status: "paid", status: "complete",
  payment_intent: "pi_test", currency: "bdt", amount_total: 80000, livemode: false,
  metadata: { appointment: new ObjectId().toString(), app: "caresync" },
} as Stripe.Checkout.Session;

test("require an exact paid BDT test transaction", () => {
  assert.ok(validPayment(session, 800));
  for (const change of [{ currency: "usd" }, { amount_total: 79999 }, { livemode: true },
    { payment_intent: null }, { payment_status: "unpaid" as const }, { status: "open" as const }]) {
    assert.equal(validPayment({ ...session, ...change }, 800), false);
  }
});

test("replayed success creates one receipt and preserves the visit", async () => {
  const visit = { _id: new ObjectId(session.metadata!.appointment), patientId: new ObjectId(),
    fee: 800, status: "Pending", paymentStatus: "Unpaid" };
  const receipts: unknown[] = [];
  const db = {
    client: { withSession: (fn: (session: object) => unknown) => fn({ withTransaction: (run: () => unknown) => run() }) },
    collection: () => ({
      findOne: ({ stripeSession }: { stripeSession: string }) => stripeSession === session.id ? visit : null,
      updateOne: (_: object, update: { $set: object }) => Object.assign(visit, update.$set),
      insertOne: (payment: object) => receipts.push(payment),
    }),
  } as unknown as Db;
  assert.equal(await reconcile(db, { ...session, id: "cs_other" }), false);
  assert.equal(await reconcile(db, session), true);
  assert.equal(await reconcile(db, session), true);
  assert.equal(visit.status, "Confirmed");
  assert.equal(visit.paymentStatus, "Paid");
  assert.equal(receipts.length, 1);
});

test("raw webhook accepts signed events and rejects changed payloads", async t => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET = "whsec_fixture";
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY = "sk_test_fixture");
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const payload = JSON.stringify({ type: "unrelated.event" });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
  const send = (body: string) => fetch("http://127.0.0.1:" + address.port + "/api/payments/webhook", {
    method: "POST", headers: { "Content-Type": "application/json", "Stripe-Signature": signature }, body,
  });
  assert.equal((await send(payload)).status, 200);
  assert.equal((await send(payload + " ")).status, 400);
});
