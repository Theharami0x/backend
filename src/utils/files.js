import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

export const UPLOAD_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const EXT = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };
