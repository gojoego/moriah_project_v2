import { z } from "zod";
import { paginationSchema } from "./pagination";
import { postIdParamsSchema } from "./posts";

export const commentPostParams = z.object({ postId: postIdParamsSchema.shape.id });
export const commentParams = z.object({ commentId: z.uuid() });
export const commentPreviews = z.strictObject({
    postIds: z.array(commentPostParams.shape.postId).min(1).max(20),
});
export const commentOwnership = z.strictObject({
    ids: z.array(commentParams.shape.commentId).min(1).max(50),
});
export const commentStatus = z.strictObject({ status: z.enum(["published", "hidden"]) });
export const createCommentSchema = z.strictObject({
    content: z.string().trim().min(1).refine(value =>
        !value.includes("\0") && Array.from(value).length <= 2000
    ),
});

// Oldest-first threads advance beyond the last (timestamp, id) pair.
export const commentPagination = z.strictObject({
    limit: paginationSchema.shape.limit,
    offset: paginationSchema.shape.offset,
    after: paginationSchema.shape.before,
    afterCreatedAt: z.iso.datetime().refine(value =>
        !value.startsWith("0000-") && !/\.\d{7}/.test(value)
    ).optional(),
}).refine(({ after, afterCreatedAt, offset }) =>
    (!after && !afterCreatedAt) || (!!after && !!afterCreatedAt && offset === 0)
);

export type CommentPage = z.infer<typeof commentPagination>;
export type CommentStatus = z.infer<typeof commentStatus>["status"];
