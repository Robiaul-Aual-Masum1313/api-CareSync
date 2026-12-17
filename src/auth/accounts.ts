import { ObjectId } from "mongodb";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { jwt } from "better-auth/plugins";
import { database } from "../db/client.js";

export const adminEmail = "admin@caresync.com";
export const origin = process.env.CLIENT_ORIGIN || "http://localhost:3000";
const google = process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  ? { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET }
  : undefined;
export const googleEnabled = Boolean(google);
export const configured = () => (process.env.BETTER_AUTH_SECRET || process.env.JWT_SECRET || "").length >= 32;

export async function createAuth(seedAdmin = false) {
  if (!configured()) throw Error("Missing Better Auth secret");
  const db = await database();
  await Promise.all([
    db.collection("user").createIndex({ email: 1 }, { unique: true }),
    db.collection("session").createIndex({ token: 1 }, { unique: true }),
    db.collection("account").createIndex({ providerId: 1, accountId: 1 }, { unique: true }),
    db.collection("session").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
  return betterAuth({
    appName: "CareSync",
    baseURL: origin,
    secret: process.env.BETTER_AUTH_SECRET || process.env.JWT_SECRET,
    trustedOrigins: [origin],
    database: mongodbAdapter(db, { client: db.client }),
    emailAndPassword: { enabled: true, minPasswordLength: 6, autoSignIn: !seedAdmin },
    socialProviders: google ? { google } : {},
    account: { accountLinking: { enabled: false } },
    user: { additionalFields: {
      role: { type: "string", input: false, defaultValue: "patient", required: true },
      suspended: { type: "boolean", input: false, defaultValue: false, required: true },
    } },
    hooks: { before: createAuthMiddleware(async ctx => {
      if (ctx.path !== "/sign-up/email") return;
      const { password, role, image } = ctx.body;
      if (role !== undefined && !["patient", "operator"].includes(role)) {
        throw new APIError("BAD_REQUEST", { message: "Invalid account type." });
      }
      if (image && !/^https:\/\//i.test(image)) throw new APIError("BAD_REQUEST", { message: "Use an HTTPS image URL." });
      if (typeof password !== "string" || !/[A-Z]/.test(password) || !/[a-z]/.test(password)) {
        throw new APIError("BAD_REQUEST", { message: "Include uppercase and lowercase letters." });
      }
    }) },
    databaseHooks: { session: { create: { before: async session => {
      const suspended = await db.collection("user").findOne({ _id: new ObjectId(session.userId), suspended: true }, { projection: { _id: 1 } });
      if (suspended) throw new APIError("FORBIDDEN", { message: "This account is suspended." });
    } } }, user: { create: { before: async (user, ctx) => {
      const admin = user.email.toLowerCase() === adminEmail;
      if (admin && !seedAdmin) throw new APIError("BAD_REQUEST", { message: "Email unavailable." });
      const operator = ctx?.path === "/sign-up/email" && ctx.body?.role === "operator";
      return { data: { ...user, role: admin ? "admin" : operator ? "operator" : "patient" } };
    } } } },
    plugins: [jwt({ jwt: {
      issuer: origin, audience: "caresync-api", expirationTime: "5m",
      definePayload: ({ session }) => ({ sid: session.id }),
    } })],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;
export function getAuth() {
  return instance ??= createAuth().catch(error => {
    instance = undefined;
    throw error;
  });
}

