export function departmentChange(body: Record<string, unknown>) {
  const { action, name, previous } = body || {};
  if (action !== "add" && action !== "rename" && action !== "remove") return null;
  if (typeof name !== "string" || !name.trim() || name.length > 80) return null;
  return { action, name, previous: typeof previous === "string" ? previous : "" };
}
