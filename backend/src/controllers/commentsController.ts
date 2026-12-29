import type { Request, Response } from "express";
import type { AuthRequest } from "../types/auth";
import {
    commentOwnership, commentPagination, commentParams, commentPostParams, commentPreviews, commentStatus, createCommentSchema,
} from "../schemas/comments";
import { commentPreviewsService, createCommentService, listCommentsService } from "../services/commentsService";
import { deleteOwnComment, getOwnedCommentIds, moderateComment } from "../db/queries/comments";

export async function commentPreviewsController(req: Request, res: Response) {
    res.set("Cache-Control", "no-store");
    const input = commentPreviews.safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: "Invalid story IDs" });
    return res.json(await commentPreviewsService(input.data.postIds));
}

export async function listCommentsController(req: Request, res: Response) {
    res.set("Cache-Control", "no-store");
    const params = commentPostParams.safeParse(req.params);
    const page = commentPagination.safeParse(req.query);
    if (!params.success || !page.success) return res.status(400).json({ error: "Invalid post ID or pagination" });

    const comments = await listCommentsService(params.data.postId, page.data);
    if (!comments) return res.status(404).json({ error: "Post not found" });
    return res.json(comments);
}

export async function createCommentController(req: AuthRequest, res: Response) {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const params = commentPostParams.safeParse(req.params);
    const input = createCommentSchema.safeParse(req.body);
    if (!params.success) return res.status(400).json({ error: "Invalid post ID" });
    if (!input.success) return res.status(400).json({ error: "Provide only a comment of 1 to 2,000 characters" });

    const comment = await createCommentService(params.data.postId, req.user, input.data.content);
    if (!comment) return res.status(404).json({ error: "Post not found" });
    return res.status(201).json(comment);
}

export async function commentOwnershipController(req: AuthRequest, res: Response) {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const input = commentOwnership.safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: "Invalid comment IDs" });
    return res.json(await getOwnedCommentIds(req.user.id, input.data.ids));
}

export async function deleteCommentController(req: AuthRequest, res: Response) {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const params = commentParams.safeParse(req.params);
    if (!params.success) return res.status(400).json({ error: "Invalid comment ID" });

    const deleted = await deleteOwnComment(params.data.commentId, req.user.id);
    if (!deleted) return res.status(404).json({ error: "Comment not found" });
    return res.status(204).send();
}

export async function moderateCommentController(req: AuthRequest, res: Response) {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const params = commentParams.safeParse(req.params);
    const input = commentStatus.safeParse(req.body);
    if (!params.success || !input.success) return res.status(400).json({ error: "Invalid comment ID or status" });

    const found = await moderateComment(params.data.commentId, input.data.status, req.user);
    if (!found) return res.status(404).json({ error: "Comment not found" });
    return res.status(204).send();
}
