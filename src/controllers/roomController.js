import { db } from "../models/db.js";

const fail = (status, message) => Object.assign(new Error(message), { status });

function clean(body = {}) {
  const name = String(body.name || "").trim();
  const pricePerNight = Number(body.pricePerNight);
  const capacity = Number(body.capacity);
  const totalUnits = Number(body.totalUnits ?? 1);
  const images = (Array.isArray(body.images) ? body.images : []).map(String).filter(Boolean).slice(0, 3);
  const errors = [];
  if (!name) errors.push("Room name is required");
  if (!(pricePerNight > 0)) errors.push("Price must be more than 0");
  if (!(capacity >= 1)) errors.push("Capacity must be at least 1");
  if (!Number.isInteger(totalUnits) || totalUnits < 1) errors.push("Number of rooms must be a whole number, 1 or more");
  if (errors.length) throw fail(400, errors.join(". "));
  return {
    name,
    type: String(body.type || "Standard"),
    pricePerNight,
    capacity,
    totalUnits,
    description: String(body.description || ""),
    amenities: Array.isArray(body.amenities) ? body.amenities : [],
    images,
    image: images[0] || "", // cover photo (kept for older code)
    isActive: body.isActive !== false,
  };
}

export const listRooms = (req, res) => res.json(db.all("rooms"));

export const createRoom = (req, res) => res.status(201).json(db.insert("rooms", clean(req.body)));

export function updateRoom(req, res) {
  const room = db.update("rooms", req.params.id, clean(req.body));
  if (!room) throw fail(404, "Room not found");
  res.json(room);
}

export function deleteRoom(req, res) {
  const active = db
    .all("bookings")
    .some((b) => b.roomId === req.params.id && ["pending", "confirmed"].includes(b.status));
  if (active) throw fail(409, "This room has pending/confirmed bookings. Cancel them first, or mark the room inactive.");
  if (!db.remove("rooms", req.params.id)) throw fail(404, "Room not found");
  db.all("reviews").filter((r) => r.roomId === req.params.id).forEach((r) => db.remove("reviews", r.id));
  res.json({ message: "Room deleted" });
}
