import { db } from "../models/db.js";
import { fail } from "../utils/http.js";
import { validateStay, unitsLeft, nightsBetween, releaseExpiredHolds } from "../utils/availability.js";
import { env, razorpayReady } from "../config/env.js";
import { notifyBooking } from "../services/notify.js";
import { flagNewBooking } from "../services/adminAlerts.js";
import { summaryOf } from "./reviewController.js";
import { accessOrEmpty, signAccess } from "../utils/guestAuth.js";


const digits = (s) => String(s || "").replace(/\D/g, "");
function stayFromQuery(q) {
  if (!q.checkIn || !q.checkOut) return null;
  try {
    validateStay(q.checkIn, q.checkOut);
    return { checkIn: q.checkIn, checkOut: q.checkOut };
  } catch {
    return null; // bad dates in search: just show rooms without availability
  }
}

const withAvailability = (room, stay) => ({
  ...room,
  images: room.images?.length ? room.images : room.image ? [room.image] : [],
  totalUnits: undefined, // not needed publicly
  rating: (({ average, count }) => ({ average, count }))(summaryOf(room.id)),
  unitsLeft: stay ? unitsLeft(room, stay.checkIn, stay.checkOut) : null,
});

// ---------- rooms ----------
export function listPublicRooms(req, res) {
  releaseExpiredHolds();
  const stay = stayFromQuery(req.query);
  const guests = Number(req.query.guests) || 0;
  const rooms = db
    .all("rooms")
    .filter((r) => r.isActive && (!guests || r.capacity >= guests))
    .map((r) => withAvailability(r, stay));
  res.json(rooms);
}

export function getPublicRoom(req, res) {
  releaseExpiredHolds();
  const room = db.get("rooms", req.params.id);
  if (!room || !room.isActive) throw fail(404, "Room not found");
  res.json(withAvailability(room, stayFromQuery(req.query)));
}

// ---------- bookings ----------
function newReference() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let ref;
  do {
    ref = "BK-" + Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  } while (db.all("bookings").some((b) => b.reference === ref));
  return ref;
}

export function createBooking(req, res) {
  releaseExpiredHolds();
  const { roomId, checkIn, checkOut, guests, guestName, phone, paymentMethod, notifyVia } = req.body || {};
  const method = paymentMethod === "razorpay" ? "razorpay" : "pay_at_hotel";
  if (method === "razorpay" && !razorpayReady()) throw fail(400, "Online payment is not available right now. Please choose Pay at hotel.");
  const via = (Array.isArray(notifyVia) ? notifyVia : ["whatsapp"]).filter((c) => ["sms", "whatsapp"].includes(c));

  const room = db.get("rooms", roomId);
  if (!room || !room.isActive) throw fail(404, "Room not found");
  validateStay(checkIn, checkOut);

  const g = Number(guests) || 1;
  if (g < 1 || g > room.capacity) throw fail(400, `This room fits up to ${room.capacity} guests`);
  if (!String(guestName || "").trim()) throw fail(400, "Please enter your name");
  if (digits(phone).length < 10) throw fail(400, "Please enter a valid 10-digit mobile number");

  // Availability check and insert happen in the same synchronous step, so two people
  // cannot grab the last room at the same moment. (With a real DB we'll use a transaction.)
  if (unitsLeft(room, checkIn, checkOut) < 1)
    throw fail(409, "Sorry, this room is fully booked for those dates. Please choose different dates.");

  const nights = nightsBetween(checkIn, checkOut);
  let booking = db.insert("bookings", {
    reference: newReference(),
    roomId: room.id,
    roomName: room.name,
    guestName: String(guestName).trim(),
    phone: String(phone).trim(),
    guests: g,
    checkIn,
    checkOut,
    nights,
    totalAmount: nights * room.pricePerNight,
    status: "pending",
    paymentStatus: "unpaid",
    paymentMethod: method,
    notifyVia: via,
    holdUntil: method === "razorpay" ? new Date(Date.now() + env.holdMinutes * 60000).toISOString() : null,
  });
  notifyBooking(booking, "created");
  // Pay-at-hotel bookings are real bookings right away. Online ones count once they are paid (see paymentController).
  if (method !== "razorpay") booking = flagNewBooking(booking, "new");

  // The guest who just booked can pay / view THIS booking right away, without a code.
  const access = accessOrEmpty(req);
  access.ids.push(booking.id);
  res.status(201).json({ ...booking, guestToken: signAccess(access) });
}
