import { Router } from "express";
import { authMiddleware } from "../../middleware/auth";
import { commentAccessLimiter } from "../../middleware/rateLimit";
import { commentOwnershipController, deleteCommentController } from "../../controllers/commentsController";

const router = Router();
router.use(commentAccessLimiter, authMiddleware);
router.post("/me/ownership", commentOwnershipController);
router.delete("/:commentId", deleteCommentController);
export default router;
