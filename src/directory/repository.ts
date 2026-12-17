import type { Db } from "mongodb";
import { samples } from "./samples.js";

export type Specialist = (typeof samples)[number] & {
  verified: boolean;
  active: boolean;
  demo?: boolean;
  sampleKey?: string;
};

const fields = {
  _id: 1, name: 1, specialty: 1, city: 1, clinic: 1, rating: 1, fee: 1,
};

function directory(specialists: typeof samples, demo: boolean) {
  return {
    demo,
    departments: [...new Set(specialists.map(d => d.specialty))],
    specialists,
  };
}

export function preview() {
  return directory([...samples].sort((a, b) => b.rating - a.rating), true);
}

export async function loadDirectory(db: Db) {
  const doctors = db.collection<Specialist>("specialists");
  const find = (demo: boolean) => doctors.find(
    { active: true, verified: true, demo: demo ? true : { $ne: true } },
    { projection: fields },
  ).sort({ rating: -1, name: 1 }).toArray();

  const real = await find(false);
  if (real.length) return directory(real, false);
  const examples = await find(true);
  return examples.length ? directory(examples, true) : preview();
}

