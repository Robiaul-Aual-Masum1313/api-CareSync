# CareSync test payments

Configure the API locally and on Vercel. Keep secrets out of the web project and Git.

- Set STRIPE_SECRET_KEY to the Stripe sandbox secret key beginning with sk_test_.
- Set CLIENT_ORIGIN to the frontend origin for each environment.
- Register https://api-caresync.vercel.app/api/payments/webhook in the same Stripe sandbox for checkout.session.completed and checkout.session.expired.
- Set STRIPE_WEBHOOK_SECRET to that endpoint's signing secret on Vercel and redeploy.
- For local webhook forwarding, run `stripe listen --events checkout.session.completed,checkout.session.expired --forward-to localhost:5000/api/payments/webhook` and use the signing secret printed by that listener in the local API environment. Restart the API after changes.

Use synthetic patient information. Reserve a future visit and choose Pay with Stripe. Use a [Stripe test card](https://docs.stripe.com/testing). Returning without paying keeps the booking pending. A successful payment should show one BDT transaction, a downloadable receipt, and a confirmed appointment. Check the same transaction ID in the admin payment view.

The browser sends only the appointment reference. The API reads the fee in taka from MongoDB, creates card Checkout in minor units, and records a payment only after verifying the session against that appointment. Webhook delivery and authenticated return verification share the same transaction. A paid booking cannot be cancelled through the unpaid cancellation flow.

Run `npm test` for signature, amount and duplicate-delivery checks. These tests use synthetic sessions and do not contact Stripe.
