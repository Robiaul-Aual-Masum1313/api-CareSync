import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import app from "./app.js";
import { database, disconnect } from "./db/client.js";
import { samples } from "./directory/samples.js";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";

const uri = process.env.MONGODB_TEST_URI;
test("isolated MongoDB directory lifecycle", { skip: !uri }, async t => {
  assert.match(uri!, /^mongodb:\/\/127\.0\.0\.1:\d+\/?$/);
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = "caresync_test_" + randomUUID().replaceAll("-", "");
  const [db, other] = await Promise.all([database(), database()]);
  t.after(async () => {
    try { await db.dropDatabase(); } finally { await disconnect(); }
  });
  assert.equal(db.client, other.client);
  const server = app.listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = "http://127.0.0.1:" + address.port + "/api/";
  const home = async () => (await fetch(base + "home")).json();
  assert.equal((await fetch(base + "ready")).status, 200);
  assert.equal((await home()).demo, true);
  const collection = db.collection("specialists");
  for (let i = 0; i < 2; i++) {
    execFileSync(process.execPath, ["--import", "tsx", "src/db/seed.ts"]);
  }
  assert.equal(await collection.countDocuments(), 6);
  await collection.updateOne({ name: samples[0].name }, { $set: { rating: 5 } });
  assert.equal((await home()).specialists[0].rating, 5);
  await collection.insertMany([
    { ...samples[0], verified: false, active: true },
    { ...samples[1], verified: true, active: false },
    { ...samples[2], verified: true, active: true, privateNotes: "omit" },
  ]);
  const result = await home();
  assert.equal(result.demo, false);
  assert.equal(result.specialists.length, 1);
  const { _id, ...fields } = result.specialists[0];
  assert.match(_id, /^[a-f0-9]{24}$/);
  assert.deepEqual(fields, samples[2]);
});

