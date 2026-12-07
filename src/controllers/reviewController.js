import { db } from "../models/db.js";
import { fail } from "../utils/http.js";

const newest = (a, b) => b.createdAt.localeCompare(a.createdAt);
const tidy = (s, max) => String(s || "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);

/** Average stars and how many people gave each star, from visible reviews only. */
export function summaryOf(roomId) {
  const rows = db.all("reviews").filter((r) => r.roomId === roomId && !r.hidden);
  const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  rows.forEach((r) => { breakdown[r.rating] += 1; });
  const average = rows.length ? Math.round((rows.reduce((t, r) => t + r.rating, 0) / rows.length) * 10) / 10 : 0;
  return { average, count: rows.length, breakdown, rows };
}

function activeRoom(id) {
  const room = db.get("rooms", id);
  if (!room || !room.isActive) throw fail(404, "Room not found");
  return room;
}

function payloadOf(roomId, limit = 100, offset = 0) {
  const { average, count, breakdown, rows } = summaryOf(roomId);
  const page = rows.sort(newest).slice(offset, offset + limit);
  return {
    average, count, breakdown,
    hasMore: offset + page.length < count,
    reviews: page.map(({ id, name, city, rating, comment, createdAt }) => ({ id, name, city, rating, comment, createdAt })),
  };
}

export function listReviews(req, res) {
  activeRoom(req.params.id);
  res.set("Cache-Control", "no-store"); // always fresh, never an old copy from the browser
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 100));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  res.json(payloadOf(req.params.id, limit, offset));
}

// No sign-up: anyone can leave a review with their name and city. Spam is limited by
// a no-links rule, a duplicate check, a per-visitor rate limit (see routes) and admin moderation.
export function addReview(req, res) {
  activeRoom(req.params.id);
  const name = tidy(req.body?.name, 60);
  const city = tidy(req.body?.city, 60);
  const comment = tidy(req.body?.comment, 1000);
  const rating = Number(req.body?.rating);

  if (name.length < 2) throw fail(400, "Please enter your name");
  if (city.length < 2) throw fail(400, "Please enter your city");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw fail(400, "Please choose a star rating from 1 to 5");
  if (comment.length < 5) throw fail(400, "Please write a short comment (at least 5 characters)");
  if (/https?:\/\/|www\./i.test(comment)) throw fail(400, "Please do not include links in your review");
  if (db.all("reviews").some((r) => r.roomId === req.params.id && r.name.toLowerCase() === name.toLowerCase() && r.comment === comment))
    throw fail(409, "You have already posted this review");

  db.insert("reviews", { roomId: req.params.id, name, city, rating, comment, hidden: false });
  // answer with the updated list so the page can show the new review straight away
  res.status(201).json({ message: "Thank you! Your review is now live.", ...payloadOf(req.params.id, 5, 0) });
}

// ---------- admin ----------
export function adminListReviews(req, res) {
  const rooms = db.all("rooms");
  res.json(
    db.all("reviews").sort(newest).map((r) => ({ ...r, roomName: rooms.find((x) => x.id === r.roomId)?.name || "(deleted room)" }))
  );
}

export function adminHideReview(req, res) {
  const r = db.update("reviews", req.params.id, { hidden: !!req.body?.hidden });
  if (!r) throw fail(404, "Review not found");
  res.json(r);
}

export function adminDeleteReview(req, res) {
  if (!db.remove("reviews", req.params.id)) throw fail(404, "Review not found");
  res.json({ message: "Review deleted" });
}
