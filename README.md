# CareSync API

Express 5 and TypeScript API for the [CareSync frontend](https://web-caresync.vercel.app/). The [deployed API](https://api-caresync.vercel.app/api/health) runs on Vercel.

## Features and review access

The API supports verified specialist searches, slot collision checks, patient bookings, operator analytics, admin review, [Stripe sandbox payments](STRIPE.md) and private PDF invoices. Set GEMINI_API_KEY for fictional directory questions. GEMINI_MODEL defaults to gemini-3.1-flash-lite. Keyword search remains available when Gemini cannot respond.

## Reviewer access

[Sign in](https://web-caresync.vercel.app/login) with the matching password supplied privately by the project owner. Please use fictional data only.

| Role | Email | Starting point |
| --- | --- | --- |
| Patient | caresync-patient-847c3f65@example.com | [Bookings](https://web-caresync.vercel.app/dashboard/patient?tab=appointments) |
| Doctor / operator | caresync-operator-57e2005f@example.com | [Practice profile](https://web-caresync.vercel.app/dashboard/operator?tab=profile) |
| Administrator | admin@caresync.com | [Applications](https://web-caresync.vercel.app/dashboard/admin?tab=doctors) |

The reviewer operator starts without an approved profile. Submit fictional credentials and a sample certificate for review. Approval publishes the profile and switches the directory from demo listings to approved operators. Add future slots before testing a booking. The [registration page](https://web-caresync.vercel.app/register) also supports separate patient and operator accounts.

## Local development

Use Node.js 24 and npm. Run these commands in PowerShell from the API repository.

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
# Configure the ignored .env file before starting the server.
npm run dev
```

The local server listens on port 5000 by default. Set CLIENT_ORIGIN to the frontend origin without a trailing slash. Use http://localhost:3000 locally and https://web-caresync.vercel.app in production.

## MongoDB Atlas

Set MONGODB_URI in the ignored backend .env and in the Vercel API project. Use the Atlas driver connection string with the database user's encoded credentials. Keep this setting server-side. MONGODB_DB selects the database and defaults to caresync. Configure database access for the application and allow the relevant client addresses in Atlas. Restart the local server or redeploy the API after changing the environment.

- GET /api/health checks whether Express is running.
- GET /api/ready pings MongoDB. It returns 503 if the URI is missing or the database cannot be reached.
- GET /api/home lists active, verified specialists in descending rating order. Public fields are name, specialty, city, clinic, rating and fee. When no verified active real profiles exist, the endpoint serves labeled demo profiles from MongoDB or the built-in preview. A configured connection failure returns an error.

To populate an assignment demo database, first check that MONGODB_DB points to the intended database. Run `npm run seed` from the API repository. This creates indexes and inserts missing fictional profiles in the specialists collection. Repeated runs preserve existing records. No seed runs automatically on deployment.

## Tests and build

Run `npm test` for HTTP tests. For the optional MongoDB lifecycle and concurrent booking tests, set MONGODB_TEST_URI to a single-node loopback MongoDB replica set such as mongodb://127.0.0.1:27017 before running tests. The test creates and drops a temporary, randomly named database. It refuses remote hosts.

Run `npm run typecheck`, `npm run build` and `npm start` to check types, compile and serve the compiled API. Vercel uses the Express export from src/index.ts.

## Authentication

Set BETTER_AUTH_SECRET to a random value of at least 32 characters. Use the same secret for instances sharing a database because the JWT plugin stores encrypted signing keys there. CLIENT_ORIGIN is the frontend URL. The frontend proxies /api/auth/* to Express so Better Auth cookies stay on the frontend host.

For Google OAuth, set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the backend and register both callback URLs.

- http://localhost:3000/api/auth/callback/google
- https://web-caresync.vercel.app/api/auth/callback/google

Patients and operators can register with email and password. A new Google account starts as a patient. To seed the reserved assignment administrator, provide ADMIN_PASSWORD in the local environment and run `npm run seed:admin`. The seed leaves existing accounts unchanged.

Use the Better Auth session to request a short-lived JWT at /api/auth/token. Send it as a Bearer token to protected endpoints. The API verifies the signature with Better Auth, checks the session is still active, and reads the current role from MongoDB.

## Profile photos

Set IMGBB_API_KEY only in the backend environment. POST /api/profile/avatar accepts a raw JPEG, PNG or WebP body with a Bearer token, up to 3 MiB and 25 megapixels. The API strips metadata and uploads a WebP to ImgBB. Photos are accessible by URL. Better Auth stores the URL in user.image. Replacing an avatar does not delete the old hosted file.

## Deployment checklist

1. Use a separate Atlas database for development. Booking transactions require a replica set. Set MONGODB_URI, MONGODB_DB, CLIENT_ORIGIN and BETTER_AUTH_SECRET before launching the API.
2. For a new demo database, use npm run seed and set ADMIN_PASSWORD privately before npm run seed:admin. Never put working passwords or provider keys in the example file.
3. Configure Google OAuth, IMGBB_API_KEY, GEMINI_API_KEY and the [Stripe sandbox keys and webhook](STRIPE.md). Enable the two Stripe events on the deployed API endpoint.
4. Run the [web client](https://github.com/Robiaul-Aual-Masum1313/web-CareSync) with NEXT_PUBLIC_API_URL pointing to this API. For production use https://api-caresync.vercel.app and the matching frontend CLIENT_ORIGIN.
5. Check [readiness](https://api-caresync.vercel.app/api/ready), sign in and refresh each role dashboard. See [test results and limitations](AUDIT.md).
