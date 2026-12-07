import { db } from "../models/db.js";
import { fail } from "../utils/http.js";
import { todayStr, releaseExpiredHolds } from "../utils/availability.js";
import { parseContact, contactMatches, accessOrEmpty, ownBooking } from "../utils/guestAuth.js";
import { notifyBooking } from "../services/notify.js";
import { sendDocument, whatsappLinkFor } from "./documentController.js";

const newest = (a, b) => b.createdAt.localeCompare(a.createdAt);

const maskPhone = (p) => "******" + String(p).replace(/\D/g, "").slice(-4);
const maskName = (n) => { const parts = String(n).trim().split(/\s+/); return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0]; };

// Bookings made on this device show everything. Bookings found only by mobile number show a masked number.
function present(b, mine, matched, rooms) {
  const { razorpayOrderId, razorpayPaymentId, notifyVia, ...rest } = b; // eslint-disable-line no-unused-vars
  const room = rooms.find((r) => r.id === b.roomId);
  const out = { ...rest, roomImage: room?.images?.[0] || room?.image || "", canManage: mine, matched };
  if (mine) return out;
  return { ...out, phone: maskPhone(b.phone), guestName: maskName(b.guestName), holdUntil: null };
}

/**
 * "My bookings": the guest gives the mobile number used while booking (no sign-up, no code).
 * Body: { contacts: ["98765 43210"] }. Bookings made on this device are included automatically.
 */
export function findBookings(req, res) {
  releaseExpiredHolds();
  const raw = Array.isArray(req.body?.contacts) ? req.body.contacts : [req.body?.contact];
  const contacts = raw.filter(Boolean).slice(0, 3).map(parseContact);
  const mine = accessOrEmpty(req).ids;
  if (!contacts.length && !mine.length) throw fail(400, "Enter the mobile number you used while booking");

  const rooms = db.all("rooms");
  res.json(
    db.all("bookings")
      .filter((b) => mine.includes(b.id) || contacts.some((c) => contactMatches(b, c)))
      .sort(newest)
      .map((b) => present(b, mine.includes(b.id), contacts.some((c) => contactMatches(b, c)), rooms))
  );
}

// The guest asks to cancel; the hotel reviews it (admin: resolveCancelRequest).
// Allowed from the booking device, or by repeating the mobile number the booking was found with.
export function requestCancel(req, res) {
  const booking = db.get("bookings", req.params.id);
  let allowed = !!booking && accessOrEmpty(req).ids.includes(booking.id);
  if (booking && !allowed) {
    const given = (Array.isArray(req.body?.contacts) ? req.body.contacts : [req.body?.contact]).filter(Boolean).slice(0, 3);
    allowed = given.some((g) => { try { return contactMatches(booking, parseContact(g)); } catch { return false; } });
  }
  if (!booking || !allowed) throw fail(404, "Booking not found");

  if (booking.status === "cancelled") throw fail(400, "This booking is already cancelled");
  if (booking.status === "completed" || booking.checkIn < todayStr())
    throw fail(400, "This stay has already started, so it cannot be cancelled online. Please contact the hotel.");
  if (booking.cancelRequest?.status === "requested")
    throw fail(400, "You have already sent a cancellation request. The hotel will get back to you soon.");

  const updated = db.update("bookings", booking.id, {
    cancelRequest: {
      status: "requested",
      reason: String(req.body?.reason || "").trim().slice(0, 300),
      requestedAt: new Date().toISOString(),
    },
  });
  notifyBooking(updated, "cancel_requested");
  res.json(updated);
}

// PDFs contain full contact details, so they are only for the device that made the booking.
export async function downloadDocument(req, res) {
  await sendDocument(res, ownBooking(req, req.params.id), req.body?.type);
}

// "Send to my WhatsApp": opens WhatsApp on the number given in the booking with the PDF link ready to send.
export function myWhatsappLink(req, res) {
  res.json(whatsappLinkFor(ownBooking(req, req.params.id), req.body?.type));
}
