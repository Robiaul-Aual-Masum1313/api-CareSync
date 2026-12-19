export function profileFields(body: unknown) {
  if (!body || typeof body !== "object") return null;
  const { name, phone, bio } = body as Record<string, unknown>;
  if (typeof name !== "string" || !name.trim() || name.length > 80 ||
      typeof phone !== "string" || phone.length > 24 ||
      typeof bio !== "string" || bio.length > 500) return null;
  const number = phone.replace(/[ ()-]/g, "");
  if (phone.trim() && !/^\+?\d{7,15}$/.test(number)) return null;
  return { name: name.trim(), phone: number, bio: bio.trim() };
}
