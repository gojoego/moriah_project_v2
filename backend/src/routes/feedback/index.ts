import { Router } from "express";
import { authMiddleware } from "../../middleware/auth";
import { feedbackRateLimiter } from "../../middleware/rateLimit";
import { createFeedbackController } from "../../controllers/feedbackController";

const router = Router();
router.post("/", feedbackRateLimiter, authMiddleware, createFeedbackController);
export default router;
