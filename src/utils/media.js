import fs from "fs";
import path from "path";
import crypto from "crypto";
import { env } from "../config/env.js";
import { fail } from "./http.js";
import { UPLOAD_DIR, EXT } from "./files.js";

// On Cloudinary, images are stored as  <CLOUDINARY_FOLDER>/<folder>/<id>  (room photos: hotel/rooms/...)

const c = env.cloudinary;
export const cloudinaryReady = () => !!(c.cloudName && c.apiKey && c.apiSecret);
const api = (p) => `https://api.cloudinary.com/v1_1/${c.cloudName}${p}`;

// Cloudinary signs requests with: sha1("key=value&key=value" (sorted) + api_secret)
export const sign = (params, secret = c.apiSecret) =>
  crypto.createHash("sha1").update(Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&") + secret).digest("hex");

export async function saveImage(buffer, mimetype, folder = "general") {
  if (cloudinaryReady()) {
    const timestamp = Math.floor(Date.now() / 1000);
    const public_id = `${c.folder}/${folder}/${crypto.randomUUID()}`;
    const form = new FormData();
    form.append("file", new Blob([buffer], { type: mimetype }), "upload");
    form.append("api_key", c.apiKey);
    form.append("timestamp", String(timestamp));
    form.append("public_id", public_id);
    form.append("signature", sign({ public_id, timestamp }));
    const r = await fetch(api("/image/upload"), { method: "POST", body: form });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw fail(502, data.error?.message || "Image upload failed. Please try again.");
    return { id: data.public_id, url: data.secure_url, folder, storage: "cloudinary" };
  }
  const name = `${folder}__${crypto.randomUUID()}${EXT[mimetype] || ".jpg"}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, name), buffer);
  return { id: name, url: `/uploads/${name}`, folder, storage: "local" };
}
