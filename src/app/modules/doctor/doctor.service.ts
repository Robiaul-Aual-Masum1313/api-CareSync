import { HttpError } from "../../errors/http-error.js";
import { database } from "../../../db/client.js";
import { configured } from "../../../db/client.js";
import { loadDirectory, preview, type Specialist } from "./doctor.repository.js";
import { schedule } from "./doctor.schedule.js";
import type { parseSearch } from "./doctor.validation.js";

export async function featured() {
  return configured() ? loadDirectory(await database()) : preview();
}

export async function details(id: string) {
  const result = await schedule(await database(), id);
  if (!result) throw new HttpError(404, "Specialist unavailable.");
  return result;
}

export async function search(parsed: NonNullable<ReturnType<typeof parseSearch>>) {
  const { filter, sort, page, limit } = parsed;
  const doctors = (await database()).collection<Specialist>("specialists");
  const active = { active: true, verified: true };
  const real = await doctors.findOne({ ...active, demo: { $ne: true } }, { projection: { _id: 1 } });
  const scope = { ...active, demo: real ? { $ne: true } : true };
  const match = { ...scope, ...filter };
  const projection = { name: 1, clinic: 1, city: 1, fee: 1, specialty: 1, rating: 1 };
  const [items, total, departments, cities] = await Promise.all([
    doctors.find(match, { projection }).sort(sort).skip((page - 1) * limit).limit(limit).toArray(),
    doctors.countDocuments(match),
    doctors.distinct("specialty", scope),
    doctors.distinct("city", scope),
  ]);
  return { items, total, page, limit, departments: departments.sort(), cities: cities.sort(), demo: !real };
}
