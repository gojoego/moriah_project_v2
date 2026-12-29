import { Router } from "express";

import {
    deletePostAdminController,
    getAdminStatsController,
    getAllPostsAdminController,
    getAllUsersAdminController,
    updateUserRoleController
} from "../../controllers/adminController"

import { moderateCommentController } from "../../controllers/commentsController";
import { rateLimiter } from "../../middleware/rateLimit";
import { authMiddleware } from "../../middleware/auth";
import { requireRole } from "../../middleware/authorize";

import {
    getSignupAccess, changeRegistrationMode, approveSignupEmail, removeSignupEmail,
} from "../../controllers/registrationController";

const router = Router();

router.use(rateLimiter);
router.use(authMiddleware);
router.use(requireRole("admin"));

router.get("/signup-access", getSignupAccess);
router.patch("/signup-access", changeRegistrationMode);
router.post("/signup-access/emails", approveSignupEmail);
router.delete("/signup-access/emails/:id", removeSignupEmail);

router.patch("/comments/:commentId/status", moderateCommentController);

router.get("/users", getAllUsersAdminController);

router.get("/posts", getAllPostsAdminController);

router.delete("/posts/:id", deletePostAdminController);

router.patch("/users/:id/role", updateUserRoleController);

router.get("/stats", getAdminStatsController);

export default router;