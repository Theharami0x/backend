import { db } from "../models/db.js";
import { notifyAdmin } from "./notify.js";

/**
 * A booking has really arrived: show it in Admin > New bookings and message the admin.
 * event: "new" | "paid" (payment on a booking the admin already knows) | "refund_needed"
 */
export function flagNewBooking(booking, event = "new") {
  let current = booking;
  if (!booking.newForAdminAt) current = db.update("bookings", booking.id, { newForAdminAt: new Date().toISOString(), adminSeenAt: null });
  notifyAdmin(current, event);
  return current;
}
