import { insertComment, listCommentPreviews, listComments, previewSize } from "../db/queries/comments";
import type { CommentPage } from "../schemas/comments";
import type { AuthUser } from "../types/auth";
import type { PublicComment } from "../types/comment";

function publicComment({ id, author_name, content, created_at }: PublicComment): PublicComment {
    return { id, author_name, content, created_at };
}

export async function commentPreviewsService(postIds: string[]) {
    const previews: Record<string, { comments: PublicComment[]; hasMore: boolean }> = {};
    for (const row of await listCommentPreviews(postIds)) {
        const preview = previews[row.post_id] ??= { comments: [], hasMore: false };
        if (preview.comments.length < previewSize) preview.comments.push(publicComment(row));
        else preview.hasMore = true;
    }
    return previews;
}

export async function listCommentsService(postId: string, page: CommentPage) {
    const comments = await listComments(postId, page);
    return comments?.map(publicComment) ?? null;
}

export async function createCommentService(postId: string, actor: AuthUser, content: string) {
    const comment = await insertComment(postId, actor, content);
    return comment && publicComment(comment);
}
