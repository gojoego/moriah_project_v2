import { pool } from "..";
import type { AuthUser } from "../../types/auth";
import type { PublicComment } from "../../types/comment";
import type { CommentPage, CommentStatus } from "../../schemas/comments";

// Preserve PostgreSQL microseconds for the next page boundary.
const publicFields = `c.id, u.display_name AS author_name, c.content,
    to_char(c.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at`;

// One extra row per story tells the feed whether it can expand the thread.
export const previewSize = 2;

export async function listCommentPreviews(postIds: string[]) {
    const result = await pool.query<PublicComment & { post_id: string }>(
        `SELECT p.id AS post_id, page.* FROM posts p
         CROSS JOIN LATERAL (
             SELECT ${publicFields}
             FROM comments c JOIN users u ON u.id = c.author_id
             WHERE c.post_id = p.id AND c.status = 'published'
             ORDER BY c.created_at, c.id LIMIT $2
         ) page
         WHERE p.id = ANY($1::uuid[]) AND p.status = 'published'
         ORDER BY p.id, page.created_at, page.id`,
        [postIds, previewSize + 1],
    );
    return result.rows;
}

export async function listComments(postId: string, page: CommentPage) {
    // A visible parent with an empty page yields a single null row. Missing parents yield none.
    const result = await pool.query<PublicComment | { id: null }>(
        `SELECT page.* FROM posts p
         LEFT JOIN LATERAL (
             SELECT ${publicFields}
             FROM comments c JOIN users u ON u.id = c.author_id
             WHERE c.post_id = p.id AND c.status = 'published'
               AND ($2::timestamptz IS NULL OR (c.created_at, c.id) > ($2::timestamptz, $3::uuid))
             ORDER BY c.created_at, c.id LIMIT $4 OFFSET $5
         ) page ON true
         WHERE p.id = $1 AND p.status = 'published'
         ORDER BY page.created_at, page.id`,
        [postId, page.afterCreatedAt ?? null, page.after ?? null, page.limit, page.offset],
    );
    if (!result.rows.length) return null;
    return result.rows.filter((row): row is PublicComment => row.id !== null);
}

export async function insertComment(postId: string, actor: AuthUser, content: string) {
    // FOR SHARE conflicts with both withdrawal (a non-key update) and deletion.
    const result = await pool.query<PublicComment>(
        `WITH parent AS (
             SELECT id FROM posts WHERE id = $1 AND status = 'published' FOR SHARE
         ), inserted AS (
             INSERT INTO comments (post_id, author_id, content)
             SELECT parent.id, u.id, $3 FROM parent
             JOIN users u ON u.id = $2 AND u.session_version = $4
             RETURNING id, author_id, content, created_at
         )
         SELECT ${publicFields} FROM inserted c JOIN users u ON u.id = c.author_id`,
        [postId, actor.id, content, actor.sessionVersion],
    );
    return result.rows[0] ?? null;
}

export async function getOwnedCommentIds(userId: string, ids: string[]) {
    const result = await pool.query<{ id: string }>(
        `SELECT c.id FROM comments c JOIN posts p ON p.id = c.post_id
         WHERE c.author_id = $1 AND c.id = ANY($2::uuid[])
           AND c.status = 'published' AND p.status = 'published'`,
        [userId, ids],
    );
    return result.rows.map(row => row.id);
}

export async function deleteOwnComment(commentId: string, userId: string) {
    const result = await pool.query(
        `DELETE FROM comments c
         WHERE c.id = $1 AND c.author_id = $2
           AND EXISTS (SELECT 1 FROM posts p WHERE p.id = c.post_id AND p.status = 'published' FOR SHARE)`,
        [commentId, userId],
    );
    return result.rowCount === 1;
}

export async function moderateComment(commentId: string, status: CommentStatus, actor: AuthUser) {
    const result = await pool.query<{ id: string }>(
        `WITH target AS MATERIALIZED (
             SELECT c.id, c.status FROM comments c
             JOIN posts p ON p.id = c.post_id
             WHERE c.id = $1 AND p.status = 'published'
               AND EXISTS (SELECT 1 FROM users WHERE id = $3 AND role = 'admin' AND session_version = $4)
             FOR SHARE OF p FOR UPDATE OF c
         ), changed AS (
             UPDATE comments c SET status = $2 FROM target
             WHERE c.id = target.id AND target.status <> $2
             RETURNING c.id
         ), audit AS (
             INSERT INTO public.admin_audit_events (actor_id, target_id, action)
             SELECT $3::uuid, id, CASE WHEN $2 = 'hidden' THEN 'comment_hidden'
                                      ELSE 'comment_published' END FROM changed
         )
         SELECT id FROM target`,
        [commentId, status, actor.id, actor.sessionVersion],
    );
    return result.rows.length === 1;
}
