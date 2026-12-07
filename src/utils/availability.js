import { db } from "../models/db.js";
import { fail } from "./http.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const todayStr = () => new Date().toISOString().slice(0, 10);
export const nightsBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);

export function validateStay(checkIn, checkOut) {
  if (!DATE_RE.test(checkIn || "") || !DATE_RE.test(checkOut || "") || isNaN(new Date(checkIn)) || isNaN(new Date(checkOut)))
    throw fail(400, "Please choose valid check-in and check-out dates");
  if (checkIn < todayStr()) throw fail(400, "Check-in date cannot be in the past");
  if (checkOut <= checkIn) throw fail(400, "Check-out must be after check-in");
  if (nightsBetween(checkIn, checkOut) > 30) throw fail(400, "You can book up to 30 nights at a time");
}

/**
 * How many rooms of this type are still free for every night of the stay.
 * A room type can have several rooms (room.totalUnits). We look at each night
 * and count how many are already taken; the busiest night decides.
 * Check-out day is free, so someone can check in the day another guest leaves.
 */
export function unitsLeft(room, checkIn, checkOut, ignoreBookingId) {
  const total = room.totalUnits || 1;
  const overlapping = db
    .all("bookings")
    .filter(
      (b) =>
        b.roomId === room.id &&
        b.status !== "cancelled" &&
        b.id !== ignoreBookingId &&
        b.checkIn < checkOut &&
        b.checkOut > checkIn
    );

  let busiest = 0;
  for (let d = new Date(checkIn + "T00:00:00Z"); d < new Date(checkOut + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.toISOString().slice(0, 10);
    const used = overlapping.filter((b) => b.checkIn <= day && b.checkOut > day).length;
    busiest = Math.max(busiest, used);
  }
  return Math.max(0, total - busiest);
}

/** Online bookings that were never paid within the hold time are cancelled so the room is free again. */
export function releaseExpiredHolds() {
  const now = new Date().toISOString();
  db.all("bookings")
    .filter((b) => b.status === "pending" && b.paymentStatus === "unpaid" && b.holdUntil && b.holdUntil < now)
    .forEach((b) =>
      db.update("bookings", b.id, { status: "cancelled", holdUntil: null, cancelReason: "Online payment was not completed in time" })
    );
}
