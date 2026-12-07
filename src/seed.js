import { pathToFileURL } from "url";
import { db } from "./models/db.js";

// 3 demo rooms with 3 photos each (pictures live in frontend/public/demo). Replace them any time in Admin > Rooms.
export const DEMO_ROOMS = [
  {
    name: "Standard Room", type: "Standard", pricePerNight: 2500, capacity: 2, totalUnits: 5,
    description: "A bright, comfortable room with a queen bed, work desk and a calm city view. A relaxed choice for solo travellers and couples.",
    amenities: ["Free WiFi", "Air conditioning", "Smart TV", "Work desk", "Tea/coffee kettle"],
    images: ["/demo/standard-1.svg", "/demo/standard-2.svg", "/demo/standard-3.svg"],
  },
  {
    name: "Deluxe Room", type: "Deluxe", pricePerNight: 4200, capacity: 3, totalUnits: 3,
    description: "A spacious room with a king bed, a cosy sitting corner and extra space to unwind. Warm finishes and thoughtful comforts for a restful stay.",
    amenities: ["Free WiFi", "Air conditioning", "Smart TV", "Sitting area", "Mini fridge", "Complimentary breakfast"],
    images: ["/demo/deluxe-1.svg", "/demo/deluxe-2.svg", "/demo/deluxe-3.svg"],
  },
  {
    name: "Family Suite", type: "Suite", pricePerNight: 7500, capacity: 5, totalUnits: 2,
    description: "Two bedrooms and a separate lounge, made for families and small groups who want room to spread out and stay together.",
    amenities: ["Free WiFi", "Air conditioning", "Smart TV", "Separate lounge", "Two bedrooms", "Complimentary breakfast"],
    images: ["/demo/suite-1.svg", "/demo/suite-2.svg", "/demo/suite-3.svg"],
  },
];

export function seedDemo({ bookings = false } = {}) {
  const rooms = DEMO_ROOMS.map((r) => db.insert("rooms", { ...r, image: r.images[0], isActive: true }));
  if (!bookings) return rooms;

  const sample = [
    ["Rahul Sharma", 0, "pending", "unpaid", 2],
    ["Priya Singh", 1, "confirmed", "paid", 3],
    ["Amit Verma", 2, "confirmed", "partial", 2],
    ["Neha Gupta", 0, "cancelled", "refunded", 1],
    ["Vikram Patel", 1, "completed", "paid", 4],
  ];
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  sample.forEach(([guestName, ri, status, paymentStatus, nights], i) => {
    const room = rooms[ri];
    db.insert("bookings", {
      reference: `BK-${1001 + i}`, roomId: room.id, roomName: room.name, guestName,
      phone: "9876543210", guests: 2,
      checkIn: day(i + 1), checkOut: day(i + 1 + nights), nights,
      paymentMethod: "pay_at_hotel", notifyVia: ["whatsapp"], totalAmount: room.pricePerNight * nights, status, paymentStatus,
    });
  });
  return rooms;
}

// npm run seed            -> add demo rooms + sample bookings (only if there are no rooms yet)
// npm run seed -- --reset -> DELETE all rooms and bookings first, then add the demo data
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--reset")) {
    db.all("rooms").forEach((r) => db.remove("rooms", r.id));
    db.all("bookings").forEach((b) => db.remove("bookings", b.id));
  }
  if (db.all("rooms").length) {
    console.log("Rooms already exist, seed skipped. (Use: npm run seed -- --reset to start over.)");
  } else {
    seedDemo({ bookings: true });
    console.log("Added 3 demo rooms and 5 sample bookings.");
  }
}
