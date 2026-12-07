import { db } from "../models/db.js";
import { env } from "../config/env.js";
import { buildPdf } from "../services/pdf.js";
import { fail } from "../utils/http.js";
import { docUrl, readDoc } from "../utils/docLinks.js";
import { toE164 } from "../utils/phone.js";

const LABEL = { confirmation: "hotel confirmation", receipt: "payment receipt" };

export function assertDocument(booking, type) {
  if (type === "confirmation") {
    if (!["confirmed", "completed"].includes(booking.status))
      throw fail(400, "The hotel confirmation is available once the booking is confirmed.");
  } else if (type === "receipt") {
    if (booking.paymentStatus !== "paid") throw fail(400, "The receipt is available once payment is received.");
  } else {
    throw fail(404, "Unknown document");
  }
}

export async function sendDocument(res, booking, type) {
  assertDocument(booking, type);
  const pdf = await buildPdf(type, booking);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${type}-${booking.reference}.pdf"`);
  res.send(pdf);
}

export async function adminDocument(req, res) {
  const booking = db.get("bookings", req.params.id);
  if (!booking) throw fail(404, "Booking not found");
  await sendDocument(res, booking, req.params.type);
}

// The private link that is sent on WhatsApp / SMS: GET /api/documents/:token
export async function documentByLink(req, res) {
  const doc = readDoc(req.params.token);
  const booking = doc && db.get("bookings", doc.id);
  if (!booking) throw fail(404, "This link has expired or is not valid");
  await sendDocument(res, booking, doc.type);
}

/**
 * "Send on WhatsApp" button: gives a wa.me link that opens WhatsApp on the number
 * the guest gave in the booking, with a message and the PDF link ready to send.
 */
export function whatsappLinkFor(booking, type) {
  assertDocument(booking, type);
  const url = docUrl(booking, type);
  const text = `Hello ${booking.guestName}, here is your ${LABEL[type]} for booking ${booking.reference} at ${env.hotel.name}:\n${url}`;
  const number = toE164(booking.phone).replace(/\D/g, "");
  return { link: url, whatsapp: `https://wa.me/${number}?text=${encodeURIComponent(text)}` };
}

export function adminWhatsappLink(req, res) {
  const booking = db.get("bookings", req.params.id);
  if (!booking) throw fail(404, "Booking not found");
  res.json(whatsappLinkFor(booking, req.body?.type));
}
