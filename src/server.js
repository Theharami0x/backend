import fs from "fs";
import app from "./app.js";
import { env } from "./config/env.js";
import { DB_FILE } from "./models/db.js";
import { seedDemo } from "./seed.js";
import { releaseExpiredHolds } from "./utils/availability.js";
import cors from "cors";

// Very first start: add 3 demo rooms so the website is not empty.
if (!fs.existsSync(DB_FILE)) {
  seedDemo();
  console.log("First start: added 3 demo rooms (change or delete them in Admin > Rooms).");
}

app.use(cors({
   origin:"https://hotel.sumitlodhi0101.workers.dev/"
}))

app.listen(env.port, () => console.log(`API running on http://localhost:${env.port}`));

// Unpaid online bookings give the room back after HOLD_MINUTES.
setInterval(releaseExpiredHolds, 60 * 1000);
