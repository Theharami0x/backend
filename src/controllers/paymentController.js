import crypto from "crypto";
import { db } from "../models/db.js";
import { env, razorpayReady } from "../config/env.js";
import { fail } from "../utils/http.js";
import { unitsLeft, releaseExpiredHolds } from "../utils/availability.js";
import { enabledChannels, notifyBooking } from "../services/notify.js";
import { flagNewBooking } from "../services/adminAlerts.js";
import { ownBooking } from "../utils/guestAuth.js";

export const getConfig = (req, res) =>
  res.json({
    hotel: env.hotel,
    hotelName: env.hotel.name,
    branding: { logo: env.hotel.logo, heroImage: env.hotel.heroImage },
    onlinePayment: razorpayReady(),
    channels: enabledChannels(),
    holdMinutes: env.holdMinutes,
  });

// Step 1: create a Razorpay order for this booking (amount is always taken from our database).
export async function createOrder(req, res) {
  if (!razorpayReady()) throw fail(503, "Online payment is not set up yet. Please choose Pay at hotel.");
  releaseExpiredHolds();
  const booking = ownBooking(req, req.body?.bookingId);
  if (booking.status === "cancelled") throw fail(400, "This booking was cancelled, so it cannot be paid. Please make a new booking.");
  if (booking.paymentStatus === "paid") throw fail(400, "This booking is already paid.");

  const auth = Buffer.from(`${env.razorpay.keyId}:${env.razorpay.keySecret}`).toString("base64");
  const r = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: Math.round(booking.totalAmount * 100), // paise
      currency: "INR",
      receipt: booking.reference,
      notes: { reference: booking.reference },
    }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw fail(502, data.error?.description || "Could not start the payment. Please try again.");

  db.update("bookings", booking.id, { razorpayOrderId: data.id, paymentMethod: "razorpay" });
  res.json({ orderId: data.id, amount: data.amount, currency: data.currency, keyId: env.razorpay.keyId, hotelName: env.hotel.name });
}

// Step 2: after the guest pays, check Razorpay's signature. Only then mark the booking paid.
export async function verifyPayment(req, res) {
  if (!razorpayReady()) throw fail(503, "Online payment is not set up");
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
  const booking = ownBooking(req, req.body?.bookingId);

  if (booking.paymentStatus === "paid") return res.json(booking); // already done
  if (!booking.razorpayOrderId || booking.razorpayOrderId !== razorpay_order_id)
    throw fail(400, "This payment does not match the booking");

  const expected = crypto.createHmac("sha256", env.razorpay.keySecret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(String(razorpay_signature || ""));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw fail(400, "Payment could not be verified");

  const patch = {
    paymentStatus: "paid",
    paymentMethod: "razorpay",
    razorpayPaymentId: razorpay_payment_id,
    paidAt: new Date().toISOString(),
    holdUntil: null,
  };
  let roomLost = false;

  if (booking.status === "pending") {
    patch.status = "confirmed"; // paid online = confirmed
  } else if (booking.status === "cancelled") {
    // The hold expired while the guest was paying. Re-open it if the room is still free.
    const room = db.get("rooms", booking.roomId);
    if (room && unitsLeft(room, booking.checkIn, booking.checkOut, booking.id) >= 1) {
      patch.status = "confirmed";
      patch.cancelReason = null;
    } else {
      roomLost = true; // money received but no room left: admin must refund
      patch.cancelReason = "Paid after the hold expired and the room was no longer free. Refund needed.";
    }
  }

  let updated = db.update("bookings", booking.id, patch);
  notifyBooking(updated, roomLost ? "cancelled" : "paid");
  // tell the admin: a brand new (online) booking, a payment on an existing one, or a refund that is needed
  updated = flagNewBooking(updated, roomLost ? "refund_needed" : booking.newForAdminAt ? "paid" : "new");
  res.json(updated);
}
