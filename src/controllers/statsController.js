import { db } from "../models/db.js";

export function getStats(req, res) {
  const rooms = db.all("rooms");
  const bookings = db.all("bookings");
  const count = (fn) => bookings.filter(fn).length;
  const sum = (fn) => bookings.filter(fn).reduce((t, b) => t + b.totalAmount, 0);

  res.json({
    rooms: { total: rooms.length, active: rooms.filter((r) => r.isActive).length },
    bookings: {
      total: bookings.length,
      pending: count((b) => b.status === "pending"),
      confirmed: count((b) => b.status === "confirmed"),
      cancelled: count((b) => b.status === "cancelled"),
      newBookings: count((b) => !!b.newForAdminAt && !b.adminSeenAt),
      cancelRequests: count((b) => b.cancelRequest?.status === "requested"),
      refundsToProcess: count((b) => b.status === "cancelled" && b.paymentStatus === "paid"),
    },
    revenue: {
      received: sum((b) => b.paymentStatus === "paid"),
      awaiting: sum((b) => ["unpaid", "partial"].includes(b.paymentStatus) && b.status !== "cancelled"),
    },
    recent: bookings.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5),
  });
}
