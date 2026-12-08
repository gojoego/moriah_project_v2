import { authMiddleware } from "../../middleware/auth";
import { Router } from "express";
import { 
    rateLimiter, 
    loginAccountRateLimiter, 
    forgotPasswordAccountRateLimiter } from "../../middleware/rateLimit";

import {
    signupController,
    signupCodeController,
    loginController,
    logoutController,
    forgotPasswordController,
    resetPasswordController
} from "../../controllers/authController";

const router = Router();

router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});
router.use(rateLimiter);

router.post("/signup/code", signupCodeController);
router.post("/signup", signupController);

router.post(
    "/login", 
    loginAccountRateLimiter, 
    loginController
);

router.post(
    "/forgot-password", 
    forgotPasswordAccountRateLimiter,
    forgotPasswordController
);

router.post("/reset-password", resetPasswordController);

router.post("/logout", authMiddleware, logoutController);

export default router;