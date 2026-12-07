import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

// A private link to one PDF of one booking (hotel confirmation or payment receipt).
// It is what gets sent on WhatsApp / SMS, so the guest can open it without logging in.
// The link stops working after 30 days.
export const signDoc = (id, type) => jwt.sign({ role: "doc", id, type }, env.jwtSecret, { expiresIn: "30d" });

export function readDoc(token) {
  try {
    const p = jwt.verify(String(token || ""), env.jwtSecret);
    return p.role === "doc" ? { id: p.id, type: p.type } : null;
  } catch {
    return null;
  }
}

export const docUrl = (booking, type) => `${env.siteUrl}/api/documents/${signDoc(booking.id, type)}`;

// WhatsApp (Twilio) can only fetch a PDF from an address that is reachable from the internet.
export const isPublicUrl = (url) => !/^https?:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\])/i.test(url);
