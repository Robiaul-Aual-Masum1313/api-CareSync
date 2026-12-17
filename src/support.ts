import { Router } from "express";
import { randomUUID } from "node:crypto";
import { database } from "./db/client.js";

export const support = Router();

export function ticketFields(body: unknown) {
  if (!body || typeof body !== "object") return null;
  const extract = (key: string) => {
    const value = (body as Record<string, unknown>)[key];
    return typeof value === "string" ? value.trim() : "";
  };
  const name = extract("name");
  const email = extract("email").toLowerCase();
  const subject = extract("subject");
  const message = extract("message");
  if (!name || name.length > 80 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !subject || subject.length > 120 || !message || message.length > 2000) return null;
  return { name, email, subject, message };
}

support.post("/", async (req, res) => {
  const fields = ticketFields(req.body);
  if (!fields) return res.status(400).json({ error: "Check your name, email, subject and message." });
  const tickets = (await database()).collection("supportTickets");
  const recent = await tickets.countDocuments({
    email: fields.email, createdAt: { $gt: new Date(Date.now() - 600000) },
  }, { limit: 5 });
  if (recent >= 5) return res.status(429).json({ error: "Please wait ten minutes before submitting another ticket." });
  const reference = "CS-" + randomUUID().slice(0, 8).toUpperCase();
  await tickets.insertOne({ ...fields, reference, status: "open", createdAt: new Date() });
  res.status(201).json({ reference });
});
