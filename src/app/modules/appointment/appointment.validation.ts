import { ObjectId } from "mongodb";

export function bookingInput(body: Record<string, unknown> | null) {
  if (!body || typeof body.doctorId !== "string" || !ObjectId.isValid(body.doctorId) ||
      typeof body.start !== "string" || !Number.isFinite(Date.parse(body.start)) ||
      !["clinic", "online"].includes(String(body.mode)) || typeof body.mode !== "string" ||
      typeof body.symptoms !== "string" || !body.symptoms.trim() || body.symptoms.length > 1000) return null;
  return { doctorId: body.doctorId, start: new Date(body.start), mode: body.mode, symptoms: body.symptoms.trim() };
}
