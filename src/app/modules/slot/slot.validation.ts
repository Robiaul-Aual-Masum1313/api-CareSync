import type { Slot } from "./slot.interface.js";

export function parseSlot(input: Record<string, unknown> | null, now = new Date()): Slot | null {
  if (!input) return null;
  const { date, from, to, mode, fee } = input;
  if (typeof date !== "string" || !/^\d{4}-\d\d-\d\d$/.test(date) ||
      typeof from !== "string" || typeof to !== "string" ||
      ![from, to].every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) ||
      (mode !== "online" && mode !== "clinic") ||
      typeof fee !== "number" || !Number.isInteger(fee) || fee < 1 || fee > 10000000) return null;
  const start = new Date(date + "T" + from + ":00+06:00");
  const end = new Date(date + "T" + to + ":00+06:00");
  if (!(start > now && end > start) || new Date(+start + 21600000).toISOString().slice(0,10) !== date) return null;
  return { start, end, fee, mode };
}
