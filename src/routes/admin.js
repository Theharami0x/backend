import { Router } from "express";
import { requireAdmin } from "../middleware/auth.js";
import { listRooms, createRoom, updateRoom, deleteRoom } from "../controllers/roomController.js";
import { listBookings, updateBooking, deleteBooking, resolveCancelRequest, listNewBookings, markSeen } from "../controllers/bookingController.js";
import { adminDocument, adminWhatsappLink } from "../controllers/documentController.js";
import { upload } from "../utils/upload.js";
import { wrap } from "../utils/http.js";
import { uploadMedia } from "../controllers/mediaController.js";
import { adminListReviews, adminHideReview, adminDeleteReview } from "../controllers/reviewController.js";
import { getRevenue } from "../controllers/revenueController.js";
import { getStats } from "../controllers/statsController.js";

const router = Router();
router.use(requireAdmin);

router.get("/stats", getStats);
router.get("/revenue", getRevenue);

router.get("/rooms", listRooms);
router.post("/rooms", createRoom);
router.put("/rooms/:id", updateRoom);
router.delete("/rooms/:id", deleteRoom);

router.get("/new-bookings", listNewBookings);
router.post("/new-bookings/seen", markSeen);

router.get("/bookings", listBookings);
router.patch("/bookings/:id", updateBooking);
router.delete("/bookings/:id", deleteBooking);
router.post("/bookings/:id/cancel-request", resolveCancelRequest);

router.get("/bookings/:id/document/:type", wrap(adminDocument));
router.post("/bookings/:id/whatsapp-link", adminWhatsappLink);

router.post("/upload", upload.single("image"), wrap(uploadMedia));

router.get("/reviews", adminListReviews);
router.patch("/reviews/:id", adminHideReview);
router.delete("/reviews/:id", adminDeleteReview);


export default router;
