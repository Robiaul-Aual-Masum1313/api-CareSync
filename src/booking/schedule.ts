import { ObjectId, type Db } from "mongodb";
import type { Specialist } from "../directory/repository.js";

export type Slot = {
  start: Date;
  end: Date;
  mode: "online" | "clinic";
  fee: number;
};

const hour = 3600000;

export function demoSchedule(fee: number, now: Date): Slot[] {
  const midnight = new Date(now.getTime() + 6 * hour);
  midnight.setUTCHours(-6, 0, 0, 0);
  const slots: Slot[] = [];
  for (let day = 0; day < 7; day++) {
    for (const time of [9, 10, 11, 12, 16, 17, 18, 19]) {
      const start = new Date(midnight.getTime() + (24 * day + time) * hour);
      if (start <= now) continue;
      slots.push({ start, end: new Date(start.getTime() + hour / 2), fee,
        mode: time % 2 ? "clinic" : "online" });
    }
  }
  return slots;
}

export async function schedule(db: Db, id: string) {
  if (!ObjectId.isValid(id)) return null;
  const doctorId = new ObjectId(id);
  const doctor = await db.collection<Specialist>("specialists").findOne(
    { _id: doctorId, active: true, verified: true },
    { projection: { name: 1, specialty: 1, city: 1, clinic: 1, fee: 1, rating: 1, demo: 1, bio: 1, qualifications: 1 } },
  );
  if (!doctor) return null;
  const now = new Date();
  const slots = doctor.demo ? demoSchedule(doctor.fee, now) :
    await db.collection<Slot & { doctorId: ObjectId; active: boolean }>("slots")
      .find({ doctorId, active: true, start: { $gt: now } },
        { projection: { _id: 0, start: 1, end: 1, fee: 1, mode: 1 } })
      .sort({ start: 1 }).limit(120).toArray();
  const taken = await db.collection("appointments").distinct("start", {
    doctorId, status: { $ne: "Cancelled" }, start: { $gt: now },
  });
  const reserved = new Set(taken.map(t => t.getTime()));
  return { doctor, slots: slots.filter(slot => !reserved.has(slot.start.getTime())) };
}
