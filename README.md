# CareSync API

Express 5 and TypeScript API for the [CareSync frontend](https://web-caresync.vercel.app/). The [deployed API](https://api-caresync.vercel.app/api/health) runs on Vercel.

## Local development

Use Node.js 24 and npm. Run these commands in PowerShell from the API repository.

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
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

Run `npm test` for HTTP tests. For the optional MongoDB lifecycle test, set MONGODB_TEST_URI to a loopback MongoDB server such as mongodb://127.0.0.1:27017 before running tests. The test creates and drops a temporary, randomly named database. It refuses remote hosts.

Run `npm run typecheck`, `npm run build` and `npm start` to check types, compile and serve the compiled API. Vercel uses the Express export from src/index.ts.
