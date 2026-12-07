import { db } from "../models/db.js";

const IST = "Asia/Kolkata"; // the hotel's day
const dayOf = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: IST }); // YYYY-MM-DD
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !isNaN(new Date(s));
const shift = (day, n) => { const d = new Date(day + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const span = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5) + 1;

/**
 * Day-wise money report.  GET /admin/revenue?from=YYYY-MM-DD&to=YYYY-MM-DD
 *  - Received: bookings marked paid (online, or at the hotel) on that day, by payment date. Amount = booking total.
 *  - Refunds:  bookings marked refunded on that day.
 *  - Net = received - refunds.
 *  - Partial payments are not counted because the amount paid is not recorded.
 */
export function getRevenue(req, res) {
  const today = dayOf(new Date().toISOString());
  let to = isDate(req.query.to) ? req.query.to : today;
  let from = isDate(req.query.from) ? req.query.from : shift(to, -29);
  if (from > to) [from, to] = [to, from];
  if (span(from, to) > 366) from = shift(to, -365);

  const days = new Map();
  for (let d = from; d <= to; d = shift(d, 1)) days.set(d, { date: d, bookings: 0, payments: 0, online: 0, hotel: 0, gross: 0, refunds: 0, net: 0 });
  const at = (iso) => days.get(dayOf(iso));

  let toCollect = 0;
  for (const b of db.all("bookings")) {
    const abandoned = b.status === "cancelled" && b.paymentStatus === "unpaid" && b.paymentMethod === "razorpay";
    if (!abandoned) { const row = at(b.createdAt); if (row) row.bookings += 1; }

    if (b.paymentStatus === "paid" || b.paymentStatus === "refunded") {
      const row = at(b.paidAt || b.createdAt);
      if (row) {
        row.payments += 1;
        row.gross += b.totalAmount;
        if (b.paymentMethod === "razorpay") row.online += b.totalAmount; else row.hotel += b.totalAmount;
      }
    }
    if (b.paymentStatus === "refunded") {
      const row = at(b.refundedAt || b.updatedAt || b.paidAt || b.createdAt);
      if (row) row.refunds += b.totalAmount;
    }
    if ((b.paymentStatus === "unpaid" || b.paymentStatus === "partial") && b.status !== "cancelled") toCollect += b.totalAmount;
  }

  const list = [...days.values()].map((r) => ({ ...r, net: r.gross - r.refunds }));
  const sum = (k) => list.reduce((t, r) => t + r[k], 0);
  res.json({
    from, to, today,
    days: list,
    totals: { bookings: sum("bookings"), payments: sum("payments"), online: sum("online"), hotel: sum("hotel"), gross: sum("gross"), refunds: sum("refunds"), net: sum("net") },
    toCollect,
  });
}
