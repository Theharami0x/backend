import { env } from "../config/env.js";

const INK = "#17282e", BRASS = "#a8832f", GREY = "#6b7a7f", LINE = "#d5dedb";
// Built-in PDF fonts cannot print the rupee sign, so amounts are written as "Rs."
const rs = (n) => "Rs. " + Number(n || 0).toLocaleString("en-IN");
const day = (s) => new Date(s + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const when = (iso) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const METHOD = { razorpay: "Paid online (Razorpay)", pay_at_hotel: "Paid at hotel" };

/** type: "confirmation" (hotel confirmation) or "receipt" (payment receipt). Returns a Buffer. */
export async function buildPdf(type, b) {
  const { default: PDFDocument } = await import("pdfkit");
  const doc = new PDFDocument({ size: "A4", margin: 50 });
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const text = (str, opts = {}) => doc.text(str, 50, doc.y, { width: 495, ...opts });
  const rule = () => { doc.moveTo(50, doc.y).lineTo(545, doc.y).strokeColor(LINE).stroke(); };
  const row = (label, value) => {
    const y = doc.y;
    doc.font("Helvetica").fontSize(11).fillColor(GREY).text(label, 50, y, { width: 150 });
    doc.font("Helvetica-Bold").fillColor(INK).text(String(value), 210, y, { width: 335 });
    doc.moveDown(0.5);
  };

  // header
  doc.font("Helvetica-Bold").fontSize(24).fillColor(INK).text(env.hotel.name, 50, 50, { width: 495 });
  doc.font("Helvetica").fontSize(10).fillColor(GREY);
  text(env.hotel.address);
  const contact = [env.hotel.phone].filter(Boolean).join("   |   ");
  if (contact) text(contact);
  doc.moveDown(0.8); rule(); doc.moveDown(1);

  doc.font("Helvetica-Bold").fontSize(18).fillColor(BRASS);
  text(type === "receipt" ? "PAYMENT RECEIPT" : "BOOKING CONFIRMATION");
  doc.moveDown(0.8);

  const nights = b.nights || Math.round((new Date(b.checkOut) - new Date(b.checkIn)) / 864e5);
  const paid = b.paymentStatus === "paid";

  if (type === "receipt") {
    row("Receipt no.", "RCPT-" + b.reference);
    row("Date", when(b.paidAt || b.updatedAt || b.createdAt));
    row("Received from", b.guestName);
    row("Booking code", b.reference);
    row("Room", b.roomName);
    row("Stay", `${day(b.checkIn)} to ${day(b.checkOut)} (${nights} night${nights > 1 ? "s" : ""})`);
    row("Payment method", METHOD[b.paymentMethod] || METHOD.pay_at_hotel);
    if (b.razorpayPaymentId) row("Payment ID", b.razorpayPaymentId);
    doc.moveDown(0.5); rule(); doc.moveDown(0.8);
    doc.font("Helvetica-Bold").fontSize(20).fillColor(INK);
    text("Amount paid: " + rs(b.totalAmount));
    doc.moveDown(1.5);
    doc.font("Helvetica").fontSize(11).fillColor(GREY);
    text("Thank you for your payment. This is a computer-generated receipt and does not need a signature.");
  } else {
    row("Booking code", b.reference);
    row("Status", String(b.status).toUpperCase());
    row("Guest", b.guestName);
    row("Phone", b.phone);
    doc.moveDown(0.3); rule(); doc.moveDown(0.8);
    row("Room", b.roomName);
    row("Check-in", `${day(b.checkIn)} (from ${env.hotel.checkIn})`);
    row("Check-out", `${day(b.checkOut)} (until ${env.hotel.checkOut})`);
    row("Nights", nights);
    row("Guests", b.guests);
    doc.moveDown(0.3); rule(); doc.moveDown(0.8);
    row("Total amount", rs(b.totalAmount));
    row("Payment", paid ? "Paid in full" : `Due at the hotel: ${rs(b.totalAmount)}`);
    doc.moveDown(1.2);
    doc.font("Helvetica").fontSize(11).fillColor(GREY);
    text("Please show this confirmation (or your booking code) at reception along with a valid photo ID. For changes or questions, contact us using the details above.");
    doc.moveDown(1);
    doc.font("Helvetica-Bold").fillColor(INK);
    text("We look forward to welcoming you!");
  }

  doc.end();
  return done;
}
