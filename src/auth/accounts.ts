import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import type { Collection } from "mongodb";
import { z } from "zod";
import { database } from "../db/client.js";

export const email = z.email().trim().toLowerCase().max(254);
export const password = z.string().min(6).max(128).regex(/[A-Z]/).regex(/[a-z]/);
export const registration = z.object({
  name: z.string().trim().min(1).max(80),
  email,
  password,
  role: z.enum(["patient", "operator"]),
  avatar: z.union([z.url({ protocol: /^https$/ }).max(2048), z.literal("")]).default(""),
}).strict();

export type Role = "patient" | "operator" | "admin";
export type Account = {
  email: string; name: string; role: Role; avatar: string;
  passwordHash?: string; googleId?: string; suspended?: boolean;
  version: number; createdAt: Date;
};
let initialized: Promise<Collection<Account>> | undefined;

async function initialize() {
  const users = (await database()).collection<Account>("users");
  await users.createIndex({ email: 1 }, { unique: true });
  await users.createIndex({ googleId: 1 }, { unique: true, sparse: true });
  return users;
}

export function accounts() {
  return initialized ??= initialize().catch(error => {
    initialized = undefined;
    throw error;
  });
}

function derive(value: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(value, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

export async function hashPassword(value: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + (await derive(value, salt)).toString("hex");
}

export async function matches(value: string, stored?: string) {
  const [salt, hash] = stored?.split(":") ?? ["missing", ""];
  const actual = await derive(value, salt);
  const expected = Buffer.from(hash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
