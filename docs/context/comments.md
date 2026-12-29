# Comments

Covers: backend/src/controllers/commentsController.ts, backend/src/services/commentsService.ts, backend/src/db/queries/comments.ts, backend/src/schemas/comments.ts, backend/src/routes/comments/index.ts, backend/src/types/comment.ts, backend/src/tests/comments/comments.test.ts, backend/src/tests/comments/comments.integration.test.ts, backend/src/app.ts, backend/src/routes/posts/index.ts, backend/src/routes/admin/index.ts, backend/src/middleware/rateLimit.ts, supabase/migrations/20261228020000_allow_comment_audit_actions.sql, supabase/tests/comments.sql, docs/ARCHITECTURE.md, frontend/src/types/comment.ts, frontend/src/lib/api/comments.ts, frontend/src/components/comments/CommentsSection.tsx, frontend/src/components/comments/CommentForm.tsx, frontend/src/components/comments/CommentItem.tsx, frontend/src/lib/api.ts, frontend/src/app/posts/[id]/page.tsx, frontend/src/app/posts/page.tsx, frontend/src/components/posts/StoryBatch.tsx, frontend/src/components/posts/PostList.tsx, frontend/src/components/posts/PostCard.tsx, frontend/tests/comments.spec.ts

## Current view

Stories keeps each page in a session-scoped StoryBatch. It requests [inline previews](../ARCHITECTURE.md#inline-comments-on-stories) and ownership once per page, then seeds the shared CommentThread. Failed previews can be retried without losing story navigation. Expansion and mutations affect only the selected thread.

PostDetailPage remains a Server Component. Its CommentsSection renders a client thread below the remembrance cards. Public pages retain the exact timestamp cursor, independent of local creations, and merge by comment ID.
The form trims and counts Unicode code points. Successful actions focus the status announcement after rendering. Failed writes keep the draft and failed deletions keep the confirmation dialog open. Admin hiding changes visibility only.
The displayed session must match the stored bearer. Thread state resets on session or post changes. Pagination checks only new IDs, including when earlier checks are in flight. Successful mutations cancel outstanding lookups and refresh all remaining IDs in batches of up to 50. Stale responses cannot grant controls to another account.
MVP limitation: if a create commits but its response is lost, retrying the retained draft can create a duplicate. The API does not reconcile retries.

See [the comments API](../ARCHITECTURE.md#remembrance-comments) for route contracts, pagination and rollout.
The posts router runs commentCreationLimiter and authMiddleware before createCommentController. The comments router exposes public previews under the posts budget before requiring authentication for ownership and author deletion. The admin router gates status changes.
listComments uses a lateral join to distinguish an empty published page from a missing or withdrawn parent in one snapshot. The service projects four public fields. Cursors use the returned UTC value and reject year zero, offsets and precision beyond microseconds before PostgreSQL conversion.
insertComment locks the published parent FOR SHARE. A withdrawal or delete that wins the lock prevents insertion. Public reads and ownership exclude hidden comments and unpublished parents.
deleteOwnComment binds the authenticated author and published parent. moderateComment locks the target, checks current admin role and session, and writes only actual transitions to the audit journal.
The rate-limit regression sends 101 requests from one IP and checks the other budgets remain available.
Use the [verification procedure](verification.md#current-view) for the synthetic PostgreSQL checks. Editing and replies are not supported.

## Lessons
