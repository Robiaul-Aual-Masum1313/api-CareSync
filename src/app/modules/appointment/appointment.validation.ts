import { ObjectId } from "mongodb";
import type { BookingInput } from "./appointment.interface.js";

export function bookingInput(body: Record<string, unknown> | null): BookingInput | null {
  if (!body || typeof body.doctorId !== "string" || !ObjectId.isValid(body.doctorId) ||
      typeof body.start !== "string" || !Number.isFinite(Date.parse(body.start)) ||
      (body.mode !== "clinic" && body.mode !== "online") ||
      typeof body.symptoms !== "string" || !body.symptoms.trim() || body.symptoms.length > 1000) return null;
  return { doctorId: body.doctorId, start: new Date(body.start), mode: body.mode, symptoms: body.symptoms.trim() };
}
