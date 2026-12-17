import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import app from "./app.js";

test("health, homepage directory ordering and missing routes", async (t) => {
  delete process.env.MONGODB_URI;
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}`;
  const response = await fetch(url + "/api/health");
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, "ok");
  const directory = await fetch(url + "/api/home");
  assert.equal(directory.status, 200);
  const { demo, specialists, departments } = await directory.json();
  assert.equal(demo, true);
  assert.equal(new Set(departments).size, 6);
  for (const [index, doctor] of specialists.entries()) {
    assert.ok(departments.includes(doctor.specialty));
    if (index) assert.ok(doctor.rating <= specialists[index - 1].rating);
  }
  const ready = await fetch(url + "/api/ready");
  assert.equal(ready.status, 503);
  assert.equal((await ready.json()).database, "unconfigured");
  const malformed = await fetch(url + "/api/home", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: "{invalid",
  });
  assert.equal(malformed.status, 400);
  assert.deepEqual(await malformed.json(), { error: "Invalid JSON" });
  process.env.MONGODB_URI = "invalid:secret";
  const unavailable = await fetch(url + "/api/home");
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { error: "Database unavailable" });
  assert.equal((await fetch(url + "/missing")).status, 404);
});


test("protected routes reject missing bearer credentials before accessing MongoDB", async t => {
  const server = app.listen(0, "127.0.0.1");
  t.after(() => { server.close(); });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port;
  for (const path of ["appointments", "slots", "admin/users", "dashboard/patient", "dashboard/operator", "dashboard/admin"]) {
    assert.equal((await fetch(url + "/api/" + path)).status, 401, path);
  }
});
