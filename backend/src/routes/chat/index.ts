import { Router } from "express";
import { getChatResourcesController } from "../../controllers/chatController";

import { chatResourceRateLimiter } from "../../middleware/rateLimit";

const router = Router();

router.post(
    "/resources",
    chatResourceRateLimiter,
    getChatResourcesController
);

export default router;