import { Router } from "express";

import { getAllResourcesController } from "../../controllers/resourceController";

import { resourceRateLimiter } from "../../middleware/rateLimit";

const router = Router();

router.get("/", resourceRateLimiter, getAllResourcesController);

export default router;