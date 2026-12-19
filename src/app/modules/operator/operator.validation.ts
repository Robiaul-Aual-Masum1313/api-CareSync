import sharp from "sharp";
import { HttpError } from "../../errors/http-error.js";

export async function practice(body: Record<string, unknown>) {
  const fields: Record<string, string> = {};
  for (const key of ["specialty", "city", "clinic", "qualifications", "registration", "bio"]) {
    const value = body?.[key];
    if (typeof value !== "string" || !value.trim() || value.length > (key === "bio" ? 800 : 120)) {
      throw new HttpError(400, "Check the " + key + " field.");
    }
    fields[key] = value.trim();
  }
  const conditions = body.conditions ?? "";
  if (typeof conditions !== "string" || conditions.length > 300) {
    throw new HttpError(400, "List conditions in up to 300 characters.");
  }
  fields.conditions = conditions.trim();
  const credential = body.credential;
  if (credential) {
    if (typeof credential !== "string") throw new HttpError(400);
    try {
      const bytes = Buffer.from(credential, "base64");
      if (bytes.length > 2097152) throw Error();
      const image = sharp(bytes, { limitInputPixels: 25000000 });
      const info = await image.metadata();
      if (!["png","jpeg","webp"].includes(info.format || "")) throw Error();
      fields.credential = (await image.rotate().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 86 }).toBuffer()).toString("base64");
    } catch {
      throw new HttpError(400, "Choose a valid credential image up to 2 MB.");
    }
  }
  const fee = body.fee;
  if (typeof fee !== "number" || !Number.isInteger(fee) || fee < 1 || fee > 10000000) throw new HttpError(400, "Enter a positive whole fee.");
  return { fields, fee };
}
