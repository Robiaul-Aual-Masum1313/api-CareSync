# CareSync assignment audit

18 December 2026 · [Web app](https://web-caresync.vercel.app/) · [API health](https://api-caresync.vercel.app/api/health)

## Phase 14 verification

The production builds and TypeScript checks passed in both repositories. Frontend ESLint passed. All 21 backend tests passed with zero skips using an isolated local MongoDB replica set. Run npm test with MONGODB_TEST_URI pointed to a local single-node replica set as described in the README. Without that variable the two database tests skip.

| Assignment area | Evidence | Result |
| --- | --- | --- |
| Commit minimums | Both repositories exceeded the required 20 client and 12 API commits before this audit. | Met by count |
| Public navigation | Edge loaded home, filtered directory, specialist details, clinics, about, contact, registration and login on Vercel. All returned 200 and fit 360 and 1440 px widths. | Passed |
| Role dashboards | Patient, operator and admin logins survived refresh at 375 px. Wrong dashboard URLs redirected to the signed-in role. All three logged out to login. Anonymous dashboard URLs redirected to login. | Passed |
| JWT authorization | Missing bearer tokens returned 401. Wrong-role requests to slots, bookings and admin returned 403. | Passed |
| Booking collision | Two patients requested the same slot concurrently. One received 201 and one 409. Confirmed bookings also blocked duplicates. Overlapping slots and deletion of booked slots were rejected. | Passed |
| Appointment lifecycle | Local tests covered cancellation ownership, rebooking, server fee enforcement, consultation timing, completion, notes and rating. A synthetic Vercel cancellation appeared after 32.9 seconds without refreshing. | Passed with polling |
| Operator analytics | Verified paid revenue, monthly volume, cancellation exclusion, completion count and average rating against MongoDB. | Passed |
| Compound search | Tested condition, city, fee range, sorting and pagination. Vercel returned Dermatology for eczema in Dhaka below BDT 950. | Passed |
| Interface and data | Reviewed theme persistence, homepage sections, sample feedback, directory counts, support form, profile editing, operator notes and admin controls. Checked source for filler text and browser dialogs. | Code review |

## Changes made

- Visible patient and operator dashboards fetch updates every 30 seconds and on tab return. Profile edits are excluded. A failed background request leaves the previous view in place until retry.
- Operators can list conditions for review and search. Demo specialty keywords support existing seed records.
- Approved non-demo specialists have a visible verification label in the directory and on their profile.

## Prior evidence and remaining checks

- Earlier phases exercised Stripe test Checkout, signed callbacks, PDF downloads, saved specialists, theme persistence, and real Gemini department classification. These external workflows were not all repeated in Phase 14.
- Stripe uses dashboard query parameters for success and cancellation. Card declines stay in hosted Checkout for retry. There is no separate failure page. No live payments were made.
- Gemini is limited to educational directory matching with fictional examples and emergency messaging. Personalized medical triage is outside the implemented scope.
- Google OAuth consent, a new ImgBB upload, Stripe decline and cancellation, and all browser engines were not independently verified in this run.
- Demo clinics and planned advisors are identified as such. Online bookings schedule a visit without hosting video calls.

## Final deployment review

- Verified patient and operator reviewer sign-ins and authorized dashboard responses. The operator starts unverified. Reviewer passwords remain private, which differs from the published-credentials requirement.
- Stripe sandbox displayed the expected card decline. Returning to CareSync preserved the pending appointment without a payment record. Cancelling the appointment expired the open Stripe session.
- The deployed ImgBB endpoint uploaded a synthetic color square. Google sign-in returned the expected Google authorization host and deployed callback. Personal account consent and callback completion remain untested.
- Both repositories are public. The deployed frontend is https://web-caresync.vercel.app/ while the brief lists caresync-health.vercel.app. No custom alias was assigned.
