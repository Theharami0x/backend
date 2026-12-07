import { db } from "../models/db.js";
import { unitsLeft } from "../utils/availability.js";
import { notifyBooking } from "../services/notify.js";

export const BOOKING_STATUS = ["pending", "confirmed", "cancelled", "completed"];
export const PAYMENT_STATUS = ["unpaid", "partial", "paid", "refunded"];

const fail = (status, message) => Object.assign(new Error(message), { status });

export const listBookings = (req, res) =>
  res.json(db.all("bookings").sort((a, b) => b.createdAt.localeCompare(a.createdAt)));

// "New" = a real booking the admin has not looked at yet.
export const isNewBooking = (b) => !!b.newForAdminAt && !b.adminSeenAt;

export const listNewBookings = (req, res) =>
  res.json(db.all("bookings").filter(isNewBooking).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));

// body: { id } for one booking, or { all: true } for every new booking
export function markSeen(req, res) {
  const now = new Date().toISOString();
  if (req.body?.all) {
    db.all("bookings").filter(isNewBooking).forEach((b) => db.update("bookings", b.id, { adminSeenAt: now }));
    return res.json({ ok: true });
  }
  const booking = db.update("bookings", String(req.body?.id || ""), { adminSeenAt: now });
  if (!booking) throw fail(404, "Booking not found");
  res.json(booking);
}

export function updateBooking(req, res) {
  const { status, paymentStatus } = req.body || {};
  const patch = {};
  if (status !== undefined) {
    if (!BOOKING_STATUS.includes(status)) throw fail(400, "Invalid booking status");
    patch.status = status;
  }
  if (paymentStatus !== undefined) {
    if (!PAYMENT_STATUS.includes(paymentStatus)) throw fail(400, "Invalid payment status");
    patch.paymentStatus = paymentStatus;
  }

  const current = db.get("bookings", req.params.id);
  if (!current) throw fail(404, "Booking not found");

  // Re-activating a cancelled booking: make sure the room is still free for those dates.
  if (current.status === "cancelled" && patch.status && patch.status !== "cancelled") {
    const room = db.get("rooms", current.roomId);
    if (!room || unitsLeft(room, current.checkIn, current.checkOut, current.id) < 1)
      throw fail(409, "Cannot re-open: the room is fully booked for these dates now.");
  }
  if (patch.paymentStatus === "paid" && current.paymentStatus !== "paid") patch.paidAt = new Date().toISOString();
  if (patch.paymentStatus === "refunded" && current.paymentStatus !== "refunded") patch.refundedAt = new Date().toISOString();
  if (isNewBooking(current)) patch.adminSeenAt = new Date().toISOString(); // the admin is acting on it, so it is no longer "new"

  // Admin cancelled a booking that had a pending cancel request = request approved.
  if (patch.status === "cancelled" && current.cancelRequest?.status === "requested") {
    patch.cancelRequest = { ...current.cancelRequest, status: "approved", resolvedAt: new Date().toISOString() };
  }

  const booking = db.update("bookings", req.params.id, patch);

  // Tell the guest about what changed (WhatsApp / SMS, whichever they chose).
  if (patch.status && patch.status !== current.status) {
    const event = { confirmed: "confirmed", cancelled: "cancelled", completed: "completed" }[patch.status];
    if (event) notifyBooking(booking, event);
  }
  if (patch.paymentStatus && patch.paymentStatus !== current.paymentStatus) {
    const event = { paid: "paid", refunded: "refunded" }[patch.paymentStatus];
    if (event) notifyBooking(booking, event);
  }
  res.json(booking);
}

/** Admin answers a guest's cancel request: { action: "approve" | "reject", note } */
export function resolveCancelRequest(req, res) {
  const { action, note } = req.body || {};
  const booking = db.get("bookings", req.params.id);
  if (!booking) throw fail(404, "Booking not found");
  if (booking.cancelRequest?.status !== "requested") throw fail(400, "There is no pending cancel request on this booking");

  const resolvedAt = new Date().toISOString();
  let updated;
  if (action === "approve") {
    const why = booking.cancelRequest.reason ? `: ${booking.cancelRequest.reason}` : "";
    updated = db.update("bookings", booking.id, {
      status: "cancelled",
      holdUntil: null,
      cancelReason: `Cancelled at the guest's request${why}`,
      cancelRequest: { ...booking.cancelRequest, status: "approved", resolvedAt },
    });
    notifyBooking(updated, "cancelled");
  } else if (action === "reject") {
    updated = db.update("bookings", booking.id, {
      cancelRequest: { ...booking.cancelRequest, status: "rejected", resolvedAt, note: String(note || "").trim().slice(0, 300) },
    });
    notifyBooking(updated, "cancel_rejected");
  } else {
    throw fail(400, "Action must be approve or reject");
  }
  res.json(updated);
}

export function deleteBooking(req, res) {
  if (!db.remove("bookings", req.params.id)) throw fail(404, "Booking not found");
  res.json({ message: "Booking deleted" });
}
