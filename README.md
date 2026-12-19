# CareSync – Healthcare Appointment API

CareSync's REST API connects the specialist directory, appointment calendar and payment history. It authenticates users, prevents conflicting reservations and supplies the patient, operator and administrator dashboards.

## 🌐 Live API

[API health](https://api-caresync.vercel.app/api/health) · [Database readiness](https://api-caresync.vercel.app/api/ready) · [CareSync website](https://web-caresync.vercel.app/)

## ✨ Key Features

- **Authentication and roles** — Email and Google sign-in through Better Auth. Protected routes verify the JWT, active session and current account permissions.
- **Specialist directory** — Search by name, condition or clinic and combine department, location and fee filters with sorting and pagination.
- **Scheduling** — Check overlapping slots and use MongoDB transactions and a unique index to prevent double bookings.
- **Consultations** — Track attendance and appointment progress, store consultation notes and prescriptions, and collect ratings.
- **Payments** — Create Stripe test sessions using the stored fee. Signed webhooks and return verification share one settlement process to prevent duplicate receipts.
- **Invoices** — Generate PDF invoices for paid visits with doctor registration details, a fee breakdown and payment confirmation.
- **Administration** — Review private credential images, manage departments and accounts, and aggregate revenue, bookings and ratings.
- **Directory assistant** — Match fictional examples to available departments with Gemini. If the provider is unavailable, the API labels keyword search results.
- **Profile images** — Validate images, remove metadata and upload avatars to ImgBB. Credential documents stay separate from public avatars.

## 🛠️ Technology Stack

| Area | Technologies |
| --- | --- |
| Runtime and framework | Node.js, Express 5, TypeScript |
| Database | MongoDB Atlas, MongoDB Node.js driver |
| Authentication | Better Auth, MongoDB adapter, JWT, Google OAuth |
| Payments and invoices | Stripe Checkout, webhooks, PDFKit |
| Integrations | Gemini API, ImgBB, Sharp |
| Development and testing | tsx, Node.js test runner |
| Hosting | Vercel |

## 🧩 Backend Architecture

The API uses a feature-based modular pattern. [src/index.ts](src/index.ts) starts the local server and exports the Express app for Vercel. [src/app.ts](src/app.ts) sets up the app, registers the routes and installs error handling.

```text
src/
├── index.ts
├── app.ts
├── app/
│   ├── config/          Shared origin and authentication settings
│   ├── errors/          Client-safe HTTP errors
│   ├── interfaces/      Typed request handlers and session identity
│   ├── middlewares/     JWT checks, role checks, cache policy and error handling
│   ├── routes/          API registration and request parsing
│   └── modules/
│       ├── appointment/
│       │   ├── appointment.route.ts
│       │   ├── appointment.controller.ts
│       │   ├── appointment.service.ts
│       │   ├── appointment.validation.ts
│       │   └── appointment.interface.ts
│       └── ...          Other features use the layers they need
├── db/                  MongoDB connection and seed scripts
└── tests/               Unit and HTTP integration tests
```

### How an appointment is booked

1. The [route registry](src/app/routes/index.ts) checks the patient session for requests under `/api/appointments`.
2. The [appointment router](src/app/modules/appointment/appointment.route.ts) maps `POST /` to the booking controller.
3. The [controller](src/app/modules/appointment/appointment.controller.ts) validates the input and passes the authenticated patient ID to the service.
4. The [service](src/app/modules/appointment/appointment.service.ts) checks the schedule, reads the stored fee and reserves the slot. MongoDB enforces uniqueness if two patients submit at once.
5. The controller returns HTTP 201 for a new booking. The shared error handler returns HTTP 409 if the slot is taken.

### Feature modules

| Area | Modules |
| --- | --- |
| Accounts and profiles | auth, avatar, patient, operator |
| Finding care | doctor, department, assistant |
| Consultations | slot, appointment, visit |
| Payments and operations | payment, analytics, admin, support |

Services accept data rather than Express request or response objects. Keep the Better Auth handler, avatar upload and signed Stripe webhook ahead of the global JSON parser. The webhook needs the original bytes to verify its signature.

## 📦 Installation Instructions

Use Node.js 24, npm, Git and MongoDB Atlas or a local MongoDB replica set. Booking and payment transactions require replica-set support.

### 1. Clone the Repository

```bash
git clone https://github.com/Robiaul-Aual-Masum1313/api-CareSync.git
```

### 2. Navigate to the Project Directory

```bash
cd api-CareSync
```

### 3. Install Dependencies

```bash
npm ci
```

### 4. Configure Environment Variables

Copy `.env.example` to `.env` in the project root. Use a separate development database and keep the populated file out of Git.

```dotenv
PORT=5000
CLIENT_ORIGIN=http://localhost:3000
MONGODB_URI=mongodb://127.0.0.1:27017
MONGODB_DB=caresync_dev
BETTER_AUTH_SECRET=

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
ADMIN_PASSWORD=
IMGBB_API_KEY=
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.1-flash-lite
```

**Core configuration**

- Replace `MONGODB_URI` with your Atlas connection string if you use Atlas. Set `MONGODB_DB` to the database you intend to use.
- Set `CLIENT_ORIGIN` to the frontend origin without a trailing slash. The frontend proxies Better Auth requests to this service.
- Generate a private `BETTER_AUTH_SECRET` of at least 32 characters. Instances sharing a database must use the same secret.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

**Optional integrations**

| Variables | Setup |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Create a Google OAuth web client and register the frontend callbacks below. |
| `ADMIN_PASSWORD` | Set a private password before running the admin seed. |
| `IMGBB_API_KEY` | Enable avatar uploads. Anyone with the hosted image URL can view it. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Use a sandbox key and the signing secret for the current endpoint. See the [Stripe setup guide](STRIPE.md). |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Enable Gemini directory matching. Use fictional examples and omit personal medical information. |

Register the Google callback URLs for the environments you use.

```text
http://localhost:3000/api/auth/callback/google
https://web-caresync.vercel.app/api/auth/callback/google
```

### 5. Run the Development Server

To populate a development database with fictional specialists, run `npm run seed`. To create the initial administrator, set `ADMIN_PASSWORD` and run `npm run seed:admin`. The seed commands preserve existing profiles and accounts. Neither runs automatically.

```bash
npm run dev
```

Check [server health](http://localhost:5000/api/health) and [database connectivity](http://localhost:5000/api/ready). Start the [frontend](https://github.com/Robiaul-Aual-Masum1313/web-CareSync) in another terminal.

## 🔌 API Overview

Use the base URL `http://localhost:5000/api` locally. For protected routes, obtain a JWT from `GET /api/auth/token` using a signed-in session and send `Authorization: Bearer <token>`.

| Method | Path relative to the base URL | Access |
| --- | --- | --- |
| GET | `/doctors?department=Cardiology&location=Dhaka&sort=lowest&page=1` | Public |
| GET | `/doctors/:id` | Public |
| GET, POST | `/appointments` | Patient |
| PATCH | `/appointments/:id/cancel` | Patient |
| POST | `/appointments/:id/checkout` | Patient |
| GET | `/patient/payments/:id/receipt` | Payment owner |
| POST | `/patient/assistant` | Patient |
| GET, POST | `/slots` | Operator |
| GET | `/operator/visits`, `/analytics/operator` | Operator |
| GET | `/admin/overview`, `/admin/payments` | Administrator |
| POST | `/payments/webhook` | Stripe signature |

## 🚀 Build for Production

```bash
npm run typecheck
npm test
npm run build
npm start
```

For the database integration tests, set `MONGODB_TEST_URI` to a single-node local replica set such as `mongodb://127.0.0.1:27017` before running `npm test`. These tests create and remove randomly named test databases. They skip when the variable is absent.

On Vercel, configure the backend variables, set `CLIENT_ORIGIN=https://web-caresync.vercel.app` and register the [Stripe webhook](STRIPE.md). Check the readiness endpoint after deployment.

## 🔗 Project Repositories

- [Frontend – Next.js](https://github.com/Robiaul-Aual-Masum1313/web-CareSync)
- [Backend – Express and MongoDB](https://github.com/Robiaul-Aual-Masum1313/api-CareSync)

## 👨‍💻 Project Information

- **Developer** — [@Robiaul-Aual-Masum1313](https://github.com/Robiaul-Aual-Masum1313)
- **Project** — CareSync REST API
- **Locale** — Bangladesh · Asia/Dhaka · BDT
