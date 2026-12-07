import multer from "multer";
import { fail } from "./http.js";
import { UPLOAD_DIR, EXT } from "./files.js";

export { UPLOAD_DIR, EXT };

// The file is kept in memory first; utils/media.js then sends it to Cloudinary (or saves it locally).
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) =>
    EXT[file.mimetype] ? cb(null, true) : cb(fail(400, "Only JPG, PNG or WebP images are allowed")),
});
