import { MongoClient, type Db } from "mongodb";

let pending: Promise<MongoClient> | undefined;

export function configured() {
  return Boolean(process.env.MONGODB_URI?.trim());
}

async function openDatabase(): Promise<Db> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error("MongoDB is not configured");

  // Concurrent requests on one warm instance share a pool, including startup.
  if (!pending) {
    const client = new MongoClient(uri, {
      maxPoolSize: 5,
      maxIdleTimeMS: 60000,
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 8000,
    });
    pending = client.connect().catch(async error => {
      pending = undefined;
      await client.close();
      throw error;
    });
  }
  const client = await pending;
  return client.db(process.env.MONGODB_DB?.trim() || "caresync");
}

export async function disconnect() {
  const client = await pending;
  pending = undefined;
  await client?.close();
}

export class DatabaseUnavailable extends Error {}

export async function database() {
  try {
    return await openDatabase();
  } catch {
    throw new DatabaseUnavailable("Database unavailable");
  }
}
