import type { ObjectId } from "mongodb";

export type Patient = { name: string; phone?: string; bio?: string; saved?: ObjectId[]; updatedAt: Date };
