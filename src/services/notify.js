import { env } from "../config/env.js";
import { toE164 } from "../utils/phone.js";
import { docUrl, isPublicUrl } from "../utils/docLinks.js";

// ---------- which channels are set up ----------
export const enabledChannels = () => ({
  sms: !!(env.twilio.sid && env.twilio.token && env.twilio.smsFrom),
  whatsapp: !!(env.twilio.sid && env.twilio.token && env.twilio.whatsappFrom),
});

// ---------- message text ----------
const fmt = (s) => new Date(s + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const rs = (n) => "Rs. " + Number(n || 0).toLocaleString("en-IN");

export function compose(event, b) {
  const h = env.hotel.name;
  const stay = [
    `Room: ${b.roomName}`,
    `Check-in: ${fmt(b.checkIn)} (from ${env.hotel.checkIn})`,
    `Check-out: ${fmt(b.checkOut)} (until ${env.hotel.checkOut})`,
    `Guests: ${b.guests}`,
    `Total: ${rs(b.totalAmount)}`,
  ].join("\n");
  const manage = `Manage your booking: ${env.clientUrl}/my-bookings`;
  const sign = `- ${h}${env.hotel.phone ? ` | ${env.hotel.phone}` : ""}`;
  const hi = `Hi ${b.guestName},`;

  const build = (subject, ...parts) => ({ subject, text: [hi, ...parts, sign].filter(Boolean).join("\n\n") });

  switch (event) {
    case "created":
      return build(
        `Booking received - ${b.reference}`,
        `We have received your booking ${b.reference} at ${h}.`,
        stay,
        b.paymentMethod === "razorpay"
          ? `Please complete your online payment within ${env.holdMinutes} minutes to keep your room.`
          : "You can pay at the hotel. We will confirm your booking shortly.",
        manage
      );
    case "confirmed":
      return build(
        `Booking confirmed - ${b.reference}`,
        `Great news! Your booking ${b.reference} is confirmed.`,
        stay,
        b.paymentStatus === "paid" ? "Payment: received." : `Payment: please pay ${rs(b.totalAmount)} at the hotel.`,
        `Your hotel confirmation (PDF) is sent with this message.\n${manage}`
      );
    case "paid":
      return build(
        `Payment received - ${b.reference}`,
        `We have received your payment of ${rs(b.totalAmount)} for booking ${b.reference}. Thank you!`,
        b.status === "confirmed" ? "Your booking is confirmed." : "",
        stay,
        `Your payment receipt${b.status === "confirmed" ? " and hotel confirmation (PDF) are" : " (PDF) is"} sent with this message.\n${manage}`
      );
    case "cancelled":
      return build(
        `Booking cancelled - ${b.reference}`,
        `Your booking ${b.reference} has been cancelled.`,
        b.paymentStatus === "paid"
          ? `Since you had paid, your refund will be handled by the hotel as per our Cancellation & Refund Policy: ${env.clientUrl}/refund-policy`
          : "",
        "We hope to host you another time."
      );
    case "cancel_requested":
      return build(
        `Cancellation request received - ${b.reference}`,
        `We have received your request to cancel booking ${b.reference}.`,
        "The hotel will review it and let you know. Your booking stays active until then.",
        `Refunds follow our Cancellation & Refund Policy: ${env.clientUrl}/refund-policy`
      );
    case "cancel_rejected":
      return build(
        `Cancellation request update - ${b.reference}`,
        `We could not accept your request to cancel booking ${b.reference}, so your booking remains active.`,
        b.cancelRequest?.note ? `Note from the hotel: ${b.cancelRequest.note}` : "",
        `Please contact us if you have questions.\n${manage}`
      );
    case "refunded":
      return build(
        `Refund processed - ${b.reference}`,
        `The refund for booking ${b.reference} has been processed by the hotel. It may take a few days to show in your account.`
      );
    case "completed":
      return build(
        "Thank you for staying with us!",
        `Thank you for staying at ${h}! We hope you had a wonderful time.`,
        "Visit again soon. We would love to host you again."
      );
    default:
      return null;
  }
}

// ---------- senders ----------
async function sendTwilio(to, from, body, mediaUrl) {
  const { sid, token } = env.twilio;
  const params = new URLSearchParams({ To: to, From: from, Body: body });
  if (mediaUrl) params.append("MediaUrl", mediaUrl); // WhatsApp: the PDF arrives as a document in the chat
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params,
  });
  if (!res.ok) throw new Error(`Twilio ${res.status}: ${await res.text()}`);
}

const waFrom = () => (env.twilio.whatsappFrom.startsWith("whatsapp:") ? env.twilio.whatsappFrom : "whatsapp:" + env.twilio.whatsappFrom);
const DOC_LABEL = { confirmation: "Hotel confirmation", receipt: "Payment receipt" };

// which PDFs go with which message
const docsFor = (event, b) =>
  event === "confirmed" ? ["confirmation"] : event === "paid" ? ["receipt", ...(b.status === "confirmed" ? ["confirmation"] : [])] : [];

/**
 * Sends the message for `event` to the mobile number given in the booking, on WhatsApp and/or SMS (the guest's choice).
 * The confirmation / receipt PDF is sent straight into the WhatsApp chat (SMS gets a link instead).
 * Never throws: a failed message must not break a booking. Channels that are not set up are printed in the server console.
 */
export async function notifyBooking(booking, event) {
  try {
    const msg = compose(event, booking);
    if (!msg) return;
    const on = enabledChannels();
    const via = booking.notifyVia?.length ? booking.notifyVia : ["whatsapp"];
    const docs = docsFor(event, booking);
    const to = toE164(booking.phone);
    const jobs = [];

    for (const ch of via) {
      if (!on[ch]) {
        console.log(`[notify:${ch} not set up] ${booking.reference} ${event} -> ${msg.subject}`);
        continue;
      }
      if (ch === "sms") {
        const links = docs.map((t) => `${DOC_LABEL[t]}: ${docUrl(booking, t)}`);
        jobs.push(sendTwilio(to, env.twilio.smsFrom, [msg.text, ...links].join("\n\n")));
      } else if (ch === "whatsapp") {
        jobs.push((async () => {
          await sendTwilio("whatsapp:" + to, waFrom(), msg.text);
          for (const type of docs) {
            const url = docUrl(booking, type);
            if (isPublicUrl(url)) await sendTwilio("whatsapp:" + to, waFrom(), `${DOC_LABEL[type]} - ${booking.reference}`, url);
            else console.log(`[notify:whatsapp] ${DOC_LABEL[type]} PDF not sent: SITE_URL in backend/.env is not a public address (${url})`);
          }
        })());
      }
    }
    const results = await Promise.allSettled(jobs);
    results.filter((r) => r.status === "rejected").forEach((r) => console.error(`[notify failed] ${booking.reference} ${event}:`, r.reason?.message || r.reason));
  } catch (err) {
    console.error("[notify error]", err);
  }
}

// ---------- message to the hotel admin ----------
const when = (iso) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "";

export function composeAdmin(event, b) {
  const titles = {
    new: `New booking ${b.reference}`,
    paid: `Payment received for ${b.reference}`,
    refund_needed: `Refund needed: ${b.reference} was paid but the room was already taken`,
  };
  const title = titles[event] || titles.new;
  const nights = b.nights || Math.max(1, Math.round((new Date(b.checkOut) - new Date(b.checkIn)) / 864e5));
  const method = b.paymentMethod === "razorpay" ? "Online (Razorpay)" : "Pay at hotel";
  const link = `${env.clientUrl}/admin/new-bookings`;

  // [emoji, label, value]
  const rowsList = [
    ["🕒", "Booked on", when(b.createdAt)],
    b.paidAt && ["✅", "Paid on", when(b.paidAt)],
    ["👤", "Guest", b.guestName],
    ["📞", "Mobile", b.phone],
    ["🏨", "Room", b.roomName],
    ["👥", "Guests", String(b.guests)],
    ["📅", "Check-in", `${fmt(b.checkIn)} (from ${env.hotel.checkIn})`],
    ["📅", "Check-out", `${fmt(b.checkOut)} (until ${env.hotel.checkOut})`],
    ["🌙", "Nights", String(nights)],
    ["💰", "Total", rs(b.totalAmount)],
    ["💳", "Payment", `${method} - ${b.paymentStatus}`],
  ].filter(Boolean);

  const plain = [title, "", ...rowsList.map(([, l, v]) => `${l}: ${v}`), `Open: ${link}`].join("\n");
  // WhatsApp understands *bold*, so the labels stand out
  const whatsapp = [`🛎️ *${title.toUpperCase()}*`, "", ...rowsList.map(([e, l, v]) => `${e} *${l}:* ${v}`), "", `👉 ${link}`].join("\n");
  return { subject: `[${env.hotel.name}] ${title}`, text: plain, whatsapp };
}

/** Tells the admin on WhatsApp (or SMS if WhatsApp is not set up). Never throws. */
export async function notifyAdmin(booking, event = "new") {
  try {
    const msg = composeAdmin(event, booking);
    const on = enabledChannels();
    const { phone } = env.adminNotify;
    const jobs = [];
    if (phone && on.whatsapp) {
      const from = env.twilio.whatsappFrom.startsWith("whatsapp:") ? env.twilio.whatsappFrom : "whatsapp:" + env.twilio.whatsappFrom;
      jobs.push(sendTwilio("whatsapp:" + toE164(phone), from, msg.whatsapp));
    } else if (phone && on.sms) {
      jobs.push(sendTwilio(toE164(phone), env.twilio.smsFrom, msg.text));
    }
    if (!jobs.length) {
      console.log(`[admin alert: no WhatsApp/SMS number set up for the admin]\n${msg.text}`);
      return;
    }
    const results = await Promise.allSettled(jobs);
    results.filter((r) => r.status === "rejected").forEach((r) => console.error(`[admin alert failed] ${booking.reference}:`, r.reason?.message || r.reason));
  } catch (err) {
    console.error("[admin alert error]", err);
  }
}
