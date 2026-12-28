import { Router } from "express";

import {
    createPostController,
    deletePostController,
    getAllPostsController, 
    getMyPostsController,
    getOwnedPostIdsController,
    getMyPostByIdController,
    getPostsByIdController,
    updatePostController
} from "../../controllers/postsController";

import { authMiddleware } from "../../middleware/auth";

import { commentCreationLimiter, postsLimiter } from "../../middleware/rateLimit";
import { createCommentController, listCommentsController } from "../../controllers/commentsController";

const router = Router();

router.post("/:postId/comments", commentCreationLimiter, authMiddleware, createCommentController);
router.use(postsLimiter);
router.get("/:postId/comments", listCommentsController);

router.get("/", getAllPostsController);

router.post("/me/ownership", authMiddleware, getOwnedPostIdsController);
router.get("/me", authMiddleware, getMyPostsController);
router.get("/me/:id", authMiddleware, getMyPostByIdController);

router.get("/:id", getPostsByIdController);

router.post("/", authMiddleware, createPostController);

router.put("/:id", authMiddleware, updatePostController);

router.delete("/:id", authMiddleware, deletePostController);

export default router;
    
    