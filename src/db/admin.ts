import "dotenv/config";
import { adminEmail } from "../app/config/env.js";
import { createAuth } from "../app/modules/auth/auth.service.js";
import { database, disconnect } from "./client.js";

try {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw Error();
  const db = await database();
  const existing = await db.collection("user").findOne({ email: adminEmail });
  if (!existing) {
    const auth = await createAuth(true);
    await auth.api.signUpEmail({ body: { email: adminEmail, password, name: "CareSync Admin" } });
    console.log("Created assignment administrator");
  } else if (existing.role === "admin") console.log("Existing administrator unchanged");
  else throw Error();
  // The adapter starts these lookups' indexes in the background. Ensure they
  // exist before the short-lived seed process disconnects.
  await Promise.all([
    db.collection("account").createIndex({ userId: 1 }, { name: "account_userId_idx" }),
    db.collection("verification").createIndex({ identifier: 1 }, { name: "verification_identifier_idx" }),
    db.collection("session").createIndex({ userId: 1 }, { name: "session_userId_idx" }),
  ]);
} catch {
  console.error("Check ADMIN_PASSWORD, database permissions and reserved email.");
  process.exitCode = 1;
} finally {
  await disconnect();
}
