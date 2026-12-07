import { fail } from "../utils/http.js";
import { saveImage } from "../utils/media.js";

// Room photos: uploaded from Admin > Rooms. Goes to Cloudinary (folder hotel/rooms) when the keys are set, else to backend/uploads.
export async function uploadMedia(req, res) {
  if (!req.file) throw fail(400, "No image received");
  res.json(await saveImage(req.file.buffer, req.file.mimetype, "rooms"));
}
