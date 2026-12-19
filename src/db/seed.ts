import "dotenv/config";
import { database, disconnect } from "./client.js";
import { samples } from "../app/modules/doctor/samples.js";
import type { Specialist } from "../app/modules/doctor/doctor.repository.js";

try {
  const db = await database();
  const doctors = db.collection<Specialist>("specialists");
  await doctors.createIndex({ active: 1, verified: 1, rating: -1, name: 1 });
  await doctors.createIndex({ sampleKey: 1 }, { unique: true, sparse: true });
  const result = await doctors.bulkWrite(samples.map(doctor => ({
    updateOne: {
      filter: { sampleKey: "demo:" + doctor.specialty, demo: true },
      update: { $setOnInsert: { ...doctor, active: true, verified: true, demo: true } },
      upsert: true,
    },
  })));
  console.log("Sample specialists inserted:", result.upsertedCount);
} catch {
  console.error("Seed failed. Check database settings, network access and permissions.");
  process.exitCode = 1;
} finally {
  await disconnect();
}
