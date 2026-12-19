export function ticketFields(body: unknown) {
  if (!body || typeof body !== "object") return null;
  const extract = (key: string) => {
    const value = (body as Record<string, unknown>)[key];
    return typeof value === "string" ? value.trim() : "";
  };
  const name = extract("name");
  const email = extract("email").toLowerCase();
  const subject = extract("subject");
  const message = extract("message");
  if (!name || name.length > 80 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !subject || subject.length > 120 || !message || message.length > 2000) return null;
  return { name, email, subject, message };
}
