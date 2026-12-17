import express, { Router } from "express";
import sharp from "sharp";
import { requireUser } from "./auth/session.js";

const types = new Map([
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

export const avatars = Router();
avatars.post("/", requireUser(), express.raw({ type: [...types.keys()], limit: "3mb", inflate: false }), async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!Buffer.isBuffer(req.body)) return res.status(415).json({ error: "Choose a JPG, PNG or WebP photo." });
  const image = await prepareAvatar(req.body, req.headers["content-type"] || "").catch(() => null);
  if (!image) return res.status(400).json({ error: "Choose a valid, still photo up to 25 megapixels." });
  const key = process.env.IMGBB_API_KEY?.trim();
  if (!key) return res.status(503).json({ error: "Photo uploads are unavailable." });
  try {
    const url = await uploadAvatar(image, key);
    return res.json({ url });
  } catch (error) {
    if (error instanceof MaintenanceError) {
      return res.status(503).json({ error: "ImgBB is under maintenance. Try again later." });
    }
    return res.status(502).json({ error: "ImgBB could not save the photo. Please retry." });
  }
});
