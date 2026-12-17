import "dotenv/config";
import { adminEmail, createAuth } from "../auth/accounts.js";
import { database, disconnect } from "./client.js";

try {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw Error();
  const auth = await createAuth(true);
  const existing = await (await database()).collection("user").findOne({ email: adminEmail });
  if (!existing) {
    await auth.api.signUpEmail({ body: { email: adminEmail, password, name: "CareSync Admin" } });
    console.log("Created assignment administrator");
  } else if (existing.role === "admin") console.log("Existing administrator unchanged");
  else throw Error();
} catch {
  console.error("Check ADMIN_PASSWORD, database permissions and reserved email.");
  process.exitCode = 1;
} finally {
  await disconnect();
}
