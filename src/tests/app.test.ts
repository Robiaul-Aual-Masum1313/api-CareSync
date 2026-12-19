import { questions } from "../app/modules/assistant/assistant.validation.js";
import { answer, directorySearch } from "../app/modules/assistant/assistant.service.js";
import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import app from "../app.js";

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
  assert.equal((await fetch(url + "/api/patient/assistant", { method: "POST" })).status, 401);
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
  for (const path of ["patient", "appointments", "slots", "admin/users", "admin/overview", "admin/doctors", "admin/departments", "admin/payments", "admin/appointments", "dashboard/patient", "dashboard/operator", "dashboard/admin"]) {
    assert.equal((await fetch(url + "/api/" + path)).status, 401, path);
  }
});
import { prepareAvatar, uploadAvatar } from "../app/modules/avatar/avatar.service.js";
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

import { parseSearch } from "../app/modules/doctor/doctor.validation.js";
import { ticketFields } from "../app/modules/support/support.validation.js";

test("directory combines filters and treats search text literally", () => {
  const params = parseSearch({ department: "Pediatrics", location: "Dhaka", minFee: "200", maxFee: "800", q: ".*", page: "2" });
  assert.equal(params?.page, 2);
  assert.equal(params?.filter.city, "Dhaka");
  assert.equal(params?.filter.specialty, "Pediatrics");
  assert.deepEqual(params?.filter.fee, { $gte: 200, $lte: 800 });
  assert.equal(String(params?.filter.$or?.[0].name), "/\\.\\*/i");
  for (const bad of [{ page: "0" }, { limit: "500" }, { sort: "__proto__" }, { minFee: "20", maxFee: "10" }, { q: ["a"] }]) {
    assert.equal(parseSearch(bad), null);
  }
});

test("support tickets reject malformed data and discard extra fields", () => {
  const fields = { name: "Test", email: "demo@example.com", subject: "Login", message: "Help" };
  assert.deepEqual(ticketFields({ ...fields, status: "closed" }), fields);
  assert.equal(ticketFields({ ...fields, email: "invalid" }), null);
  assert.equal(ticketFields({ ...fields, message: " " }), null);
});

import { profileFields } from "../app/modules/patient/patient.validation.js";

test("patient updates normalize contact fields and exclude identity and roles", () => {
  const fields = { name: " Demo ", phone: "+880 1700-000000", bio: " Hello " };
  assert.deepEqual(profileFields({ ...fields, role: "admin", email: "test@example.com", saved: [] }),
    { name: "Demo", phone: "+8801700000000", bio: "Hello" });
  for (const invalid of [{ name: " " }, { phone: "text" }, { bio: "x".repeat(501) }]) {
    assert.equal(profileFields({ ...fields, ...invalid }), null);
  }
});

import { accountChange } from "../app/modules/admin/admin.validation.js";

test("admin account actions accept only supported roles and boolean suspension", () => {
  assert.deepEqual(accountChange({ role: "operator", email: "unused" }), { role: "operator" });
  assert.deepEqual(accountChange({ suspended: false }), { suspended: false });
  assert.equal(accountChange({ suspended: "yes" }), null);
  assert.equal(accountChange({ role: "owner" }), null);
});

test("assistant limits context and blocks common contact details", () => {
  assert.deepEqual(questions(["  Find a dermatologist  "]), ["Find a dermatologist"]);
  for (const invalid of [[], [null], ["  "], ["x".repeat(601)], Array(5).fill("query"),
    ["me@example.com"], ["+880 1234 567890"], ["https://example.com"]]) {
    assert.equal(questions(invalid), null);
  }
});

test("assistant accepts only listed departments and fixed responses", () => {
  const departments = ["Dermatology"];
  assert.equal(answer("search", "Dermatology", departments).department, "Dermatology");
  for (const intent of ["search", "unknown", "outside", "emergency"]) {
    const result = answer(intent, "invented", departments);
    assert.equal(result.department, "");
    assert.ok(!result.text.includes("invented"));
  }
  assert.match(answer("emergency", "", []).text, /emergency services/);
});

test("directory fallback only returns departments from the active catalog", () => {
  assert.equal(directorySearch("itchy skin", ["Dermatology"]).department, "Dermatology");
  assert.equal(directorySearch("heart specialist", ["Dermatology"]).department, "");
  assert.equal(directorySearch("how to book", []).intent, "booking");
});

test("invoices render mixed Bengali and English names as a PDF", async () => {
  const { invoice } = await import("../app/modules/payment/payment.invoice.js");
  const { ObjectId } = await import("mongodb");
  const patientId = new ObjectId();
  const pdf = await invoice({
    _id: new ObjectId(), appointmentId: new ObjectId(), patientId, amount: 800,
    createdAt: new Date(), transactionId: "pi_fixture", status: "Paid", currency: "BDT",
  }, {
    patientId, doctorId: new ObjectId(), doctorName: "Test", doctorRegistration: "TEST-123",
    specialty: "Example", clinic: "Sample", city: "Dhaka", mode: "online",
    start: new Date(), end: new Date(Date.now() + 1800000),
  }, "মাসুম Ahmed");
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.equal(pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length, 1);
  assert.ok(pdf.toString("latin1").includes("%%EOF"));
});
