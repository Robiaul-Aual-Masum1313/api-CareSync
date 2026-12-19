import type Stripe from "stripe";

type Session = Stripe.Checkout.Session;
export function validPayment(s: Session, fee: number) {
  return !s.livemode && s.mode === "payment" && s.status === "complete" &&
    s.payment_status === "paid" && typeof s.payment_intent === "string" &&
    s.currency === "bdt" && Number.isSafeInteger(fee) && fee > 0 && s.amount_total === fee * 100;
}
