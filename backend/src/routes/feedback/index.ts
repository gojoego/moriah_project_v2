import { Router } from "express";
import { authMiddleware } from "../../middleware/auth";
import { rateLimiter } from "../../middleware/rateLimit";
import { createFeedbackController } from "../../controllers/feedbackController";

const router = Router();
router.post("/", rateLimiter, authMiddleware, createFeedbackController);
export default router;
