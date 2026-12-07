// Stops people from guessing someone else's booking.
// Only WRONG attempts (404) are counted. Too many wrong tries from one IP = blocked for a while.
const hits = new Map();

export function limitWrongLookups(max = 10, windowMs = 10 * 60 * 1000) {
  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || "unknown";
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    hits.set(key, recent);
    if (recent.length >= max) {
      return res.status(429).json({ message: "Too many wrong attempts. Please try again in a few minutes." });
    }
    res.on("finish", () => {
      if (res.statusCode === 404) {
        const list = hits.get(key) || [];
        list.push(Date.now());
        hits.set(key, list);
      }
    });
    next();
  };
}

// Counts every request (not just wrong ones). Used for "send me a code" and "check my code".
const all = new Map();
export function limitRequests(name, max, windowMs) {
  return (req, res, next) => {
    const key = `${name}:${req.ip || "unknown"}`;
    const now = Date.now();
    const recent = (all.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) return res.status(429).json({ message: "Too many attempts. Please try again in a few minutes." });
    recent.push(now);
    all.set(key, recent);
    next();
  };
}
