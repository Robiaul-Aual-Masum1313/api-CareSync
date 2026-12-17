# CareSync API

Express 5 and TypeScript backend for CareSync. Phase 1 provides a health endpoint and JSON responses for unknown routes.

## Local development

Use Node.js 24 and npm. Run these commands in PowerShell from the API repository.

```powershell
npm ci
Copy-Item .env.example .env
npm run dev
```

Check http://localhost:5000/api/health. PORT controls the local listener. CLIENT_ORIGIN should match the frontend origin without a trailing slash.

Run `npm test` for the HTTP smoke test and `npm run build` to compile. Run `npm start` for the compiled server. The Vercel entry point exports the Express application from src/index.ts.
