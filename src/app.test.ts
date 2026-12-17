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
  assert.equal((await fetch(url + "/api/profile/avatar", { method: "POST" })).status, 401);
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
import { prepareAvatar, uploadAvatar } from "./avatar.js";
import sharp from "sharp";

test("avatar validation checks the actual image and strips metadata", async () => {
  const input = await sharp({ create: { width: 900, height: 600, channels: 3, background: "teal" } })
    .withMetadata().png().toBuffer();
  await assert.rejects(prepareAvatar(input, "image/jpeg"));
  await assert.rejects(prepareAvatar(Buffer.from("invalid"), "image/png"));
  const output = await prepareAvatar(input, "image/png");
  const info = await sharp(output).metadata();
  assert.deepEqual([info.format, info.width, info.height, info.exif], ["webp", 512, 512, undefined]);
});

test("only the public ImgBB image URL is returned", async () => {
  const bytes = Buffer.from("test");
  const url = "https://i.ibb.co/example/avatar.webp";
  const result = await uploadAvatar(bytes, "test-key", async (_, init) => {
    assert.ok(init?.body instanceof FormData);
    assert.equal(init.body.get("key"), "test-key");
    const photo = init.body.get("image");
    assert.ok(photo instanceof Blob && photo.type === "image/webp");
    return Response.json({ success: true, data: { url, delete_url: "private" } });
  });
  assert.equal(result, url);
  await assert.rejects(uploadAvatar(bytes, "test-key", async () =>
    Response.json({ error: { message: "Down for maintenance" } }, { status: 400 })), /maintenance/);
  await assert.rejects(uploadAvatar(bytes, "test-key", async () =>
    Response.json({ success: true, data: { url: "https://other.example/photo" } })));
});

