export function questions(input: unknown): string[] | null {
  if (!Array.isArray(input) || !input.length || input.length > 4) return null;
  if (input.some(q => typeof q !== "string" || !q.trim() || q.length > 600 ||
    /@|(?:\d[\s().+-]*){8}|https?:\/\//i.test(q))) return null;
  return input.map(q => q.trim());
}
