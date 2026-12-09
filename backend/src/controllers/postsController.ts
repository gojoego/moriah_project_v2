import { 
    Response, 
    Request, 
    NextFunction
} from "express";

import { 
    createPostService,
    deletePostService,
    getAllPostsService,
    getMyPostsService,
    getMyPostByIdService,
    getPostsByIdService, 
    updatePostService
} from "../services/postsService";

import { getOwnedPublishedPostIds } from "../db/queries/posts";
import { z } from "zod";
import { paginationSchema } from "../schemas/pagination";

import { 
    postIdParamsSchema, 
    createPostSchema, 
    updatePostSchema 
} from "../schemas/posts"

import { AuthRequest } from "../types/auth";

import { getZodErrorMessage } from "../utils/zod";

export async function getAllPostsController(
    req: Request, 
    res: Response,
    next: NextFunction
) {
    res.set("Cache-Control", "no-store");
    const parsed = paginationSchema.safeParse(req.query);

    if (!parsed.success) {
        return res.status(400).json({
            error: "Invalid pagination parameters",
        });
    }

    try {
        const posts = await getAllPostsService(parsed.data);
        return res.status(200).json(posts);
    } catch (error) {
        next(error)
    }
}

const ownershipLookupSchema = z.object({
    ids: z.array(postIdParamsSchema.shape.id).min(1).max(50),
});

export async function getOwnedPostIdsController(req: AuthRequest, res: Response, next: NextFunction) {
    res.set("Cache-Control", "no-store");
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });

    const input = ownershipLookupSchema.safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: "Invalid post IDs" });

    try {
        return res.json(await getOwnedPublishedPostIds(req.user.id, input.data.ids));
    } catch (error) {
        next(error);
    }
}

export async function getMyPostsController(
    req: AuthRequest,
    res: Response, 
    next: NextFunction
){
    try {
        const userId = req.user?.id;

        if (!userId) {
            return res.status(401).json({ 
                error: "Unauthorized" 
            });
        }

        const posts = await getMyPostsService(userId);

        return res.status(200).json(posts);
    } catch (error) {
        next(error);
    }
}

export async function getPostsByIdController(
    req: Request,
    res: Response,
    next: NextFunction    
) {
    res.set("Cache-Control", "no-store");
    try {
        const parsed = postIdParamsSchema.safeParse(req.params);

        if (!parsed.success) {
            return res.status(400).json({
                error: "Invalid post id",
            });
        }

        const { id } = parsed.data;

        const post = await getPostsByIdService(id);

        if (!post) {
            return res.status(404).json({
                error: "Post not found"
            });
        }

        return res.status(200).json(post);
    } catch (error) {
        next(error);
    }
}

export async function getMyPostByIdController(req: AuthRequest, res: Response, next: NextFunction) {
    res.set("Cache-Control", "no-store");
    const parsed = postIdParamsSchema.safeParse(req.params);
    if (!parsed.success) return res.status(400).json({ error: "Invalid post id" });

    const actorId = req.user?.id;
    if (!actorId) return res.status(401).json({ error: "Unauthorized" });

    try {
        const post = await getMyPostByIdService(parsed.data.id, actorId);
        if (!post) return res.status(404).json({ error: "Post not found" });
        return res.status(200).json(post);
    } catch (error) {
        next(error);
    }
}

export async function createPostController(
    req: AuthRequest, 
    res: Response,
    next: NextFunction
) {
    try {
        const userId = req.user?.id;

        if (!userId) {
            return res.status(401).json({ 
                error: "Unauthorized"
            });
        }

        const parsed = createPostSchema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                error: getZodErrorMessage(parsed.error),
            });
        }

        const newPost = await createPostService(
            userId,
            parsed.data
        );

        if (!newPost) {
            return res.status(500).json({ error: "Failed to create post" });
        }

        return res.status(201).json(newPost);
    } catch(error) {
        next(error);
    }
}

export async function updatePostController(
    req: AuthRequest,
    res: Response,
    next: NextFunction
) {
    try {
        const parsedParams = postIdParamsSchema.safeParse(req.params);

        if (!parsedParams.success) {
            return res.status(400).json({
                error: "Invalid post id"
            })
        }

        const userId = req.user?.id;

        if (!userId) {
            return res.status(401).json({
                error: "Unauthorized",
            });
        }

        const parsedBody = updatePostSchema.safeParse(req.body);

        if (!parsedBody.success) {
            return res.status(400).json({
                error: getZodErrorMessage(parsedBody.error),
            });
        }

        const { id } = parsedParams.data;

        const result = await updatePostService(
            id,
            userId,
            parsedBody.data
        );

        if (result.status === "not_found") {
            return res.status(404).json({
                error: "Post not found",
            });
        }

        if (result.status === "forbidden") {
            return res.status(403).json({
                error: "Forbidden",
            });
        }

        return res.status(200).json(result.post);
    } catch(error) {
        next(error);
    }
}

export async function deletePostController(
    req: AuthRequest, 
    res: Response, 
    next: NextFunction
){
    try {
        const parsedParams = postIdParamsSchema.safeParse(req.params);

        if (!parsedParams.success) {
            return res.status(400).json({
                error: "Invalid post id"
            })
        }

        const userId = req.user?.id;

        if (!userId) {
            return res.status(401).json({
                error: "Unauthorized",
            });
        }

        const { id } = parsedParams.data;

        const result = await deletePostService(id, userId);

        if (result.status === "not_found") {
            return res.status(404).json({
                error: "Post not found",
            });
        }

        if (result.status === "forbidden") {
            return res.status(403).json({
                error: "Forbidden",
            });
        }

        return res.status(204).send();
    } catch (error) {
        next(error);
    }
}