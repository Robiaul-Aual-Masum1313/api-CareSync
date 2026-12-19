import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import app from "./app.js";
import { database, disconnect } from "./db/client.js";
import { samples } from "./app/modules/doctor/samples.js";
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
  const filtered = await (await fetch(base + "doctors?q=eczema&location=Dhaka&minFee=800&maxFee=950&limit=1")).json();
  assert.equal(filtered.total, 1);
  assert.equal(filtered.items[0].specialty, "Dermatology");
  assert.equal((await (await fetch(base + "doctors?limit=2&page=2&sort=lowest")).json()).items.length, 2);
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

test("role boundaries, competing reservations, cancellations and operator revenue", { skip: !uri }, async t => {
  assert.match(uri!, /^mongodb:\/\/127\.0\.0\.1:\d+\/?$/);
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB = "caresync_test_" + randomUUID().replaceAll("-", "");
  process.env.BETTER_AUTH_SECRET = randomUUID();
  const db = await database();
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    try { await db.dropDatabase(); } finally { await disconnect(); }
  });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = "http://127.0.0.1:" + address.port + "/api/";
  const origin = process.env.CLIENT_ORIGIN || "http://localhost:3000";
  const signup = async (role: string) => {
    const email = randomUUID() + "@example.com";
    const response = await fetch(base + "auth/sign-up/email", {
      method: "POST", headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify({ role, name: "Example User", email, password: "Test" + randomUUID() }),
    });
    const cookie = response.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
    const { token } = await (await fetch(base + "auth/token", { headers: { cookie, origin } })).json();
    const account = await db.collection("user").findOne({ email });
    return { id: account._id, call: (path: string, method = "GET", body?: object) => fetch(base + path, {
      method, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }) };
  };
  const doctor = await signup("operator");
  const patients = [await signup("patient"), await signup("patient")];
  assert.equal((await patients[0].call("admin/users")).status, 403);
  assert.equal((await doctor.call("appointments")).status, 403);
  assert.equal((await patients[0].call("slots")).status, 403);
  await db.collection("specialists").insertOne({
    ...samples[0], _id: doctor.id, operatorId: doctor.id, verified: true, active: true,
    conditions: "Example condition", registration: "TEST-14",
  });
  assert.equal((await (await fetch(base + "doctors?q=example%20condition")).json()).total, 1);
  const date = new Date(Date.now() + 172800000).toISOString().slice(0, 10);
  const slot = { date, from: "10:00", to: "10:30", fee: 800, mode: "online" };
  const created = await doctor.call("slots", "POST", slot);
  assert.equal(created.status, 201);
  const slotId = (await created.json()).id;
  assert.equal((await doctor.call("slots", "POST", { ...slot, from: "10:15" })).status, 409);
  const input = { doctorId: doctor.id, start: date + "T10:00:00+06:00", mode: "online", symptoms: "Example", fee: 1 };
  const race = await Promise.all(patients.map(p => p.call("appointments", "POST", input)));
  assert.deepEqual(race.map(r => r.status).sort(), [201,409]);
  const winner = race.findIndex(r => r.status === 201);
  const owner = patients[winner], other = patients[1 - winner];
  const { id } = await race[winner].json();
  const visits = db.collection("appointments");
  const visit = await visits.findOne({ doctorId: doctor.id });
  assert.equal(visit?.fee, 800);
  assert.equal(visit?.doctorRegistration, "TEST-14");
  assert.equal((await doctor.call("slots/" + slotId, "DELETE")).status, 409);
  assert.equal((await other.call("appointments/" + id + "/cancel", "PATCH")).status, 409);
  assert.equal((await owner.call("appointments/" + id + "/cancel", "PATCH")).status, 200);
  assert.equal((await other.call("appointments", "POST", input)).status, 201);
  await visits.updateOne({ occupied: true }, { $set: { paymentStatus: "Paid", status: "Confirmed" } });
  assert.equal((await owner.call("appointments", "POST", input)).status, 409);
  const stats = await (await doctor.call("analytics/operator")).json();
  assert.equal(stats.totalRevenue, 800);
  assert.equal(stats.monthly[0].volume, 1);
  const active = await visits.findOne({ occupied: true });
  assert.ok(active);
  const path = "operator/visits/" + active._id;
  assert.equal((await doctor.call(path, "PATCH", { action: "start" })).status, 409);
  await visits.updateOne({ _id: active._id }, { $set: { start: new Date(Date.now() - 60000) } });
  assert.equal((await doctor.call(path, "PATCH", { action: "start" })).status, 200);
  assert.equal((await doctor.call(path, "PATCH", {
    action: "complete", consultationNotes: "Sample notes", prescription: "Sample",
  })).status, 200);
  assert.equal((await other.call("appointments/" + active._id + "/rating", "PATCH", { rating: 4 })).status, 200);
  const final = await (await doctor.call("analytics/operator")).json();
  assert.equal(final.averageRating, 4);
  assert.equal(final.completed, 1);
});
