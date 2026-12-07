import { env } from "../config/env.js";

/** "98765 43210" -> "+919876543210" (uses DEFAULT_COUNTRY_CODE for 10-digit numbers). */
export function toE164(p) {
  const raw = String(p || "").trim();
  if (raw.startsWith("+")) return "+" + raw.replace(/\D/g, "");
  const digits = raw.replace(/\D/g, "").replace(/^0+/, "");
  return digits.length > 10 ? "+" + digits : env.defaultCountryCode + digits;
}
