import { HttpError } from "../../errors/http-error.js";
import { database } from "../../../db/client.js";
import { randomUUID } from "node:crypto";
import type { ticketFields } from "./support.validation.js";

export async function create(fields: NonNullable<ReturnType<typeof ticketFields>>) {
  const tickets = (await database()).collection("supportTickets");
  const recent = await tickets.countDocuments({
    email: fields.email, createdAt: { $gt: new Date(Date.now() - 600000) },
  }, { limit: 5 });
  if (recent >= 5) throw new HttpError(429, "Please wait ten minutes before submitting another ticket.");
  const reference = "CS-" + randomUUID().slice(0, 8).toUpperCase();
  await tickets.insertOne({ ...fields, reference, status: "open", createdAt: new Date() });
  return { reference };
}
