# Comments

Covers: backend/src/controllers/commentsController.ts, backend/src/services/commentsService.ts, backend/src/db/queries/comments.ts, backend/src/schemas/comments.ts, backend/src/routes/comments/index.ts, backend/src/types/comment.ts, backend/src/tests/comments/comments.test.ts, backend/src/tests/comments/comments.integration.test.ts, backend/src/app.ts, backend/src/routes/posts/index.ts, backend/src/routes/admin/index.ts, backend/src/middleware/rateLimit.ts, supabase/migrations/20261228020000_allow_comment_audit_actions.sql, supabase/tests/comments.sql, docs/ARCHITECTURE.md

## Current view

See [the comments API](../ARCHITECTURE.md#remembrance-comments) for route contracts, pagination and rollout.
The posts router runs commentCreationLimiter and authMiddleware before createCommentController. The comments router handles ownership and author deletion. The admin router gates status changes.
listComments uses a lateral join to distinguish an empty published page from a missing or withdrawn parent in one snapshot. The service projects four public fields. Cursors use the returned UTC value and reject year zero, offsets and precision beyond microseconds before PostgreSQL conversion.
insertComment locks the published parent FOR SHARE. A withdrawal or delete that wins the lock prevents insertion. Public reads and ownership exclude hidden comments and unpublished parents.
deleteOwnComment binds the authenticated author and published parent. moderateComment locks the target, checks current admin role and session, and writes only actual transitions to the audit journal.
The rate-limit regression sends 101 requests from one IP and checks the other budgets remain available.
Use the [verification procedure](verification.md#current-view) for the synthetic PostgreSQL checks. No edit, reply or frontend flow is included.

## Lessons
