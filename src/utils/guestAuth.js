import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { db } from "../models/db.js";
import { fail } from "./http.js";

export const last10 = (p) => String(p || "").replace(/\D/g, "").slice(-10);

/** The guest types the mobile number used while booking. */
export function parseContact(input) {
  const digits = String(input || "").replace(/\D/g, "");
  if (digits.length < 10) throw fail(400, "Enter the 10-digit mobile number you used while booking");
  return { type: "phone", value: digits.slice(-10) };
}

export const contactMatches = (b, c) => last10(b.phone) === c.value;

// Making a booking gives that browser a token for THAT booking (never for other bookings made with the same mobile number).
// The token is what allows full details, PDF downloads and online payment on that device.
export function readAccess(req) {
  try {
    const token = (req.headers.authorization || "").replace("Bearer ", "");
    const p = jwt.verify(token, env.jwtSecret);
    return p.role === "guest" ? { ids: p.ids || [] } : null;
  } catch {
    return null;
  }
}
export const accessOrEmpty = (req) => readAccess(req) || { ids: [] };

export const signAccess = (a) =>
  jwt.sign({ role: "guest", ids: [...new Set(a.ids)] }, env.jwtSecret, { expiresIn: `${env.guestSessionDays}d` });

export function requireGuest(req, res, next) {
  const access = readAccess(req);
  if (!access) return res.status(401).json({ message: "This is available on the device you booked from. Your PDFs were also sent to your WhatsApp." });
  req.access = access;
  next();
}

export function ownBooking(req, id) {
  const b = db.get("bookings", String(id || ""));
  if (!b || !req.access.ids.includes(b.id)) throw fail(404, "Booking not found");
  return b;
}
