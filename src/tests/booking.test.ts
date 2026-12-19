import assert from "node:assert/strict";
import test from "node:test";
import { demoSchedule } from "../app/modules/doctor/doctor.schedule.js";
import { bookingInput } from "../app/modules/appointment/appointment.validation.js";

test("Dhaka schedule rolls across year boundaries and omits past slots", () => {
  const slots = demoSchedule(800, new Date("2026-12-31T13:00:00Z"));
  assert.equal(slots.length, 48);
  assert.equal(slots[0].start.toISOString(), "2027-01-01T03:00:00.000Z");
  assert.equal(new Set(slots.map(s => +s.start)).size, slots.length);
  assert.deepEqual([...new Set(slots.map(s => s.mode))], ["clinic", "online"]);
});

test("booking input excludes client-provided identity, fees and payment status", () => {
  const request = { doctorId: "a".repeat(24), start: "2027-01-01T03:00:00Z", mode: "clinic", symptoms: " Follow-up " };
  const parsed = bookingInput({ ...request, patientId: "someone", fee: 0, status: "Confirmed" });
  assert.deepEqual(parsed, { ...request, start: new Date(request.start), symptoms: "Follow-up" });
  for (const bad of [{ doctorId: "abc" }, { start: "invalid" }, { mode: "fake" }, { symptoms: " " }, { symptoms: "a".repeat(1001) }]) {
    assert.equal(bookingInput({ ...request, ...bad }), null);
  }
});

import { parseSlot } from "../app/modules/slot/slot.validation.js";
import { visitChange } from "../app/modules/visit/visit.validation.js";

test("operator slots validate Dhaka calendar times and reject invalid dates", () => {
  const input = { date: "2030-02-28", from: "09:00", to: "09:30", mode: "online", fee: 500 };
  const now = new Date("2030-02-27");
  assert.equal(parseSlot(input, now)?.start.toISOString(), "2030-02-28T03:00:00.000Z");
  for (const bad of [{ date: "2030-02-29" }, { to: "08:30" }, { fee: -10 }, { mode: "invalid" }]) {
    assert.equal(parseSlot({ ...input, ...bad }, now), null);
  }
});

test("only in-progress consultations can issue notes", () => {
  assert.equal(visitChange({ action: "complete", prescription: "", consultationNotes: " " }), null);
  assert.deepEqual(visitChange({ action: "complete", prescription: "", consultationNotes: "Demo" })?.allowed, ["In-Progress"]);
  assert.equal(visitChange({ action: "start" })?.fields.status, "In-Progress");
});
