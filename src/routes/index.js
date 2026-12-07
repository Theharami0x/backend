import { Router } from "express";
import { login } from "../controllers/authController.js";
import adminRoutes from "./admin.js";
import publicRoutes from "./public.js";

const router = Router();

router.get("/health", (req, res) => res.json({ status: "ok", time: new Date() }));
router.post("/auth/login", login);
router.use("/admin", adminRoutes);

router.use(publicRoutes);

export default router;
