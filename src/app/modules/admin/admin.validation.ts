import { HttpError } from "../../errors/http-error.js";

export function accountChange(body: Record<string, unknown>) {
  if (typeof body?.suspended === "boolean") return { suspended: body.suspended };
  if (typeof body?.role === "string" && ["patient", "operator", "admin"].includes(body.role)) return { role: body.role };
  return null;
}

export function reviewInput(body: Record<string, unknown>) {
  const { action, reason, updatedAt } = body || {};
  if ((action !== "approve" && action !== "reject" && action !== "revoke") ||
      typeof updatedAt !== "string" || !Number.isFinite(Date.parse(updatedAt))) {
    throw new HttpError(400, "Invalid review.");
  }
  if (action === "reject" && (typeof reason !== "string" || !reason.trim() || reason.length > 500)) {
    throw new HttpError(400, "Enter a rejection reason.");
  }
  return { action, reason: typeof reason === "string" ? reason.trim() : "", updatedAt };
}
