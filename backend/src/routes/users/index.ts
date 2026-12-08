import type { AuthRequest } from "../../types/auth";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authMiddleware } from "../../middleware/auth";
import { getUserByIdController, updateDisplayNameController, deleteOwnAccountController } from "../../controllers/usersController"
const router = Router(); 

const meRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, 
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
});

router.get(
    "/me", 
    meRateLimiter, 
    authMiddleware,
    getUserByIdController 
);

router.patch(
    "/me",
    meRateLimiter,
    authMiddleware,
    updateDisplayNameController
);

const accountDeletionRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: req => (req as AuthRequest).user!.id,
});

router.delete("/me", meRateLimiter, authMiddleware, accountDeletionRateLimiter, deleteOwnAccountController);

export default router;