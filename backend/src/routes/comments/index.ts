import { Router } from "express";
import { authMiddleware } from "../../middleware/auth";
import { commentAccessLimiter, postsLimiter } from "../../middleware/rateLimit";
import { commentOwnershipController, commentPreviewsController, deleteCommentController } from "../../controllers/commentsController";

const router = Router();
router.post("/previews", postsLimiter, commentPreviewsController);
router.use(commentAccessLimiter, authMiddleware);
router.post("/me/ownership", commentOwnershipController);
router.delete("/:commentId", deleteCommentController);
export default router;
