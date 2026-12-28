import { insertComment, listComments } from "../db/queries/comments";
import type { CommentPage } from "../schemas/comments";
import type { AuthUser } from "../types/auth";
import type { PublicComment } from "../types/comment";

function publicComment({ id, author_name, content, created_at }: PublicComment): PublicComment {
    return { id, author_name, content, created_at };
}

export async function listCommentsService(postId: string, page: CommentPage) {
    const comments = await listComments(postId, page);
    return comments?.map(publicComment) ?? null;
}

export async function createCommentService(postId: string, actor: AuthUser, content: string) {
    const comment = await insertComment(postId, actor, content);
    return comment && publicComment(comment);
}
