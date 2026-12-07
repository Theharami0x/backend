import dotenv from "dotenv";
dotenv.config();

const e = process.env;

export const env = {
  port: e.PORT || 5000,
  clientUrl: e.CLIENT_URL || "http://localhost:5173",
  adminUser: e.ADMIN_USERNAME || e.ADMIN_EMAIL || "admin", // the admin login name
  siteUrl: (e.SITE_URL || e.CLIENT_URL || "http://localhost:5173").replace(/\/$/, ""), // public address of the website (used in PDF links)
  adminPassword: e.ADMIN_PASSWORD || "admin123",
  jwtSecret: e.JWT_SECRET || "dev-secret-change-me",
  hotel: {
    name: e.HOTEL_NAME || "Hotel",
    address: e.HOTEL_ADDRESS || "Hotel address, City",
    phone: e.HOTEL_PHONE || "",
    checkIn: e.CHECKIN_TIME || "12:00 PM",
    checkOut: e.CHECKOUT_TIME || "11:00 AM",
    city: e.HOTEL_CITY || "Sehore",
    state: e.HOTEL_STATE || "Madhya Pradesh",
    pincode: e.HOTEL_PINCODE || "",
    whatsapp: e.HOTEL_WHATSAPP || "",
    facebook: e.HOTEL_FACEBOOK || "",
    instagram: e.HOTEL_INSTAGRAM || "",
    logo: e.HOTEL_LOGO || "", // small square logo: "/logo.png" (file in frontend/public) or an https:// link
    heroImage: e.HOTEL_HERO_IMAGE || "", // big home page picture, same format
    mapQuery: e.HOTEL_MAP_QUERY || "", // what Google Maps should search for (default: name + address)
  },
  // The hotel owner/admin gets a WhatsApp (or SMS) message on this number when a booking comes in
  adminNotify: { phone: e.ADMIN_NOTIFY_PHONE || "" },
  razorpay: { keyId: e.RAZORPAY_KEY_ID || "", keySecret: e.RAZORPAY_KEY_SECRET || "" },
  twilio: { sid: e.TWILIO_ACCOUNT_SID || "", token: e.TWILIO_AUTH_TOKEN || "", smsFrom: e.TWILIO_SMS_FROM || "", whatsappFrom: e.TWILIO_WHATSAPP_FROM || "" },
  cloudinary: { cloudName: e.CLOUDINARY_CLOUD_NAME || "", apiKey: e.CLOUDINARY_API_KEY || "", apiSecret: e.CLOUDINARY_API_SECRET || "", folder: e.CLOUDINARY_FOLDER || "hotel" },
  guestSessionDays: Number(e.GUEST_SESSION_DAYS || 30),
  defaultCountryCode: e.DEFAULT_COUNTRY_CODE || "+91",
  holdMinutes: Number(e.HOLD_MINUTES || 15),
};

export const razorpayReady = () => !!(env.razorpay.keyId && env.razorpay.keySecret);
