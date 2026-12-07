import { Router } from "express";
import { wrap } from "../utils/http.js";
import { limitRequests } from "../middleware/rateLimit.js";
import { requireGuest } from "../utils/guestAuth.js";
import { listPublicRooms, getPublicRoom, createBooking } from "../controllers/publicController.js";
import { findBookings, requestCancel, downloadDocument, myWhatsappLink } from "../controllers/guestController.js";
import { documentByLink } from "../controllers/documentController.js";
import { listReviews, addReview } from "../controllers/reviewController.js";
import { getConfig, createOrder, verifyPayment } from "../controllers/paymentController.js";

const router = Router();
const TEN_MIN = 10 * 60 * 1000;

router.get("/config", getConfig);
router.get("/rooms", listPublicRooms);
router.get("/rooms/:id", getPublicRoom);
router.get("/rooms/:id/reviews", listReviews);
router.post("/rooms/:id/reviews", limitRequests("review", 5, TEN_MIN), addReview);
router.post("/bookings", createBooking);

// My bookings: no sign-up. The mobile number used while booking is enough to look up.
router.post("/my-bookings/find", limitRequests("find", 40, TEN_MIN), findBookings);
router.post("/my-bookings/:id/cancel", limitRequests("cancel", 20, TEN_MIN), requestCancel);
router.post("/my-bookings/:id/document", requireGuest, wrap(downloadDocument));
router.post("/my-bookings/:id/whatsapp-link", requireGuest, myWhatsappLink);

// the private PDF link that is sent on WhatsApp / SMS
router.get("/documents/:token", wrap(documentByLink));

router.post("/payments/razorpay/order", requireGuest, wrap(createOrder));
router.post("/payments/razorpay/verify", requireGuest, wrap(verifyPayment));


export default router;
