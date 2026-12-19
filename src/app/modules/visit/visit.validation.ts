export function visitChange(body: Record<string, unknown> | null) {
  if (body?.action === "start" || body?.action === "absent") {
    return {
      allowed: ["Pending", "Confirmed"],
      fields: body.action === "start"
        ? { attendance: "Present", status: "In-Progress" }
        : { attendance: "Absent", status: "No-show" },
    };
  }
  if (body?.action !== "complete") return null;
  const { prescription, consultationNotes } = body;
  if (typeof prescription !== "string" || prescription.length > 4000 ||
      typeof consultationNotes !== "string" || !consultationNotes.trim() || consultationNotes.length > 4000) return null;
  return { allowed: ["In-Progress"], fields: { status: "Completed", prescription: prescription.trim(),
    consultationNotes: consultationNotes.trim(), completedAt: new Date() } };
}
