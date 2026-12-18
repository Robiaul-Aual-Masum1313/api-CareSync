import { Router } from "express";
import type { Filter, Sort } from "mongodb";
import { database } from "../db/client.js";
import type { Specialist } from "./repository.js";

const orders: Record<string, Sort> = {
  rating: { rating: -1, name: 1, _id: 1 },
  lowest: { fee: 1, _id: 1 },
  highest: { fee: -1, _id: 1 },
  name: { name: 1, _id: 1 },
};

export function parseSearch(query: Record<string, unknown>) {
  const params: Record<string, string> = Object.create(null);
  for (const [key, value] of Object.entries(query)) {
    if (typeof value !== "string" || value.length > 100) return null;
    if (value.trim()) params[key] = value.trim();
  }
  const { q, department, location, clinic, sort = "rating", page = "1", limit = "6", minFee = "0", maxFee = "10000000" } = params;
  if (![page, limit, minFee, maxFee].every(n => /^\d{1,8}$/.test(n)) ||
      +minFee > +maxFee || +page < 1 || +page > 10000 || +limit < 1 || +limit > 48 ||
      !Object.hasOwn(orders, sort)) return null;
  const filter: Filter<Specialist> = { fee: { $gte: +minFee, $lte: +maxFee } };
  if (department) filter.specialty = department;
  if (location) filter.city = location;
  if (clinic) filter.clinic = clinic;
  if (q) {
    const term = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: term }, { clinic: term }, { city: term }, { specialty: term }, { conditions: term }, { bio: term }];
    // Seeded demo records predate the searchable conditions field.
    const examples = [
      ["Cardiology", "heart disease hypertension arrhythmia"],
      ["Neurology", "migraine headache epilepsy"],
      ["Pediatrics", "childhood fever ear infection"],
      ["Dermatology", "acne eczema rash psoriasis"],
      ["Orthopedics", "arthritis fracture joint pain"],
      ["General Medicine", "diabetes fever flu"],
    ];
    const specialties = examples.filter(([, tags]) => term.test(tags)).map(([name]) => name);
    if (specialties.length) filter.$or.push({ demo: true, specialty: { $in: specialties } });
  }
  return { filter, sort: orders[sort], page: +page, limit: +limit };
}

export const search = Router();
search.get("/", async (req, res) => {
  const parsed = parseSearch(req.query);
  if (!parsed) return res.status(400).json({ error: "Check the fee range, filters and page number." });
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
  res.json({ items, total, page, limit, departments: departments.sort(), cities: cities.sort(), demo: !real });
});
