import { HttpError } from "../../errors/http-error.js";
import sharp from "sharp";

export const types = new Map([
  ["image/jpeg", "jpeg"], ["image/png", "png"], ["image/webp", "webp"],
]);

export async function prepareAvatar(bytes: Buffer, type: string) {
  if (!types.has(type) || !bytes.length) throw Error("Unsupported image");
  const image = sharp(bytes, { limitInputPixels: 25000000, failOn: "warning" });
  const info = await image.metadata();
  if (info.format !== types.get(type) || (info.pages ?? 1) > 1) throw Error("Invalid image");
  return image.rotate().resize(512, 512, { fit: "cover", withoutEnlargement: true })
    .webp({ quality: 85 }).toBuffer();
}

class MaintenanceError extends Error {}

export async function uploadAvatar(bytes: Buffer, key: string, send = fetch) {
  const body = new FormData();
  body.set("key", key);
  body.set("image", new Blob([new Uint8Array(bytes)], { type: "image/webp" }), "avatar.webp");
  const response = await send("https://api.imgbb.com/1/upload", {
    method: "POST", body, redirect: "error", signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (/maintenance/i.test(result?.error?.message ?? "")) throw new MaintenanceError("ImgBB maintenance");
  if (!response.ok) throw Error("Upload failed");
  const url = new URL(result.data.url);
  if (!result.success || url.origin !== "https://i.ibb.co" || url.username || url.password) {
    throw Error("Unexpected image host");
  }
  return url.href;
}

export async function save(bytes: Buffer, contentType: string) {
  const image = await prepareAvatar(bytes, contentType).catch(() => null);
  if (!image) throw new HttpError(400, "Choose a valid, still photo up to 25 megapixels.");
  const key = process.env.IMGBB_API_KEY?.trim();
  if (!key) throw new HttpError(503, "Photo uploads are unavailable.");
  try {
    const url = await uploadAvatar(image, key);
    return { url };
  } catch (error) {
    if (error instanceof MaintenanceError) {
      throw new HttpError(503, "ImgBB is under maintenance. Try again later.");
    }
    throw new HttpError(502, "ImgBB could not save the photo. Please retry.");
  }
}
