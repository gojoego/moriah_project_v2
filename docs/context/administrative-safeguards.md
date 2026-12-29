# Administrative safeguards

Covers: backend/src/db/queries/admin.ts, backend/src/controllers/adminController.ts, backend/src/services/adminService.ts, backend/src/tests/admin/admin.auth.test.ts, supabase/migrations/20261208001000_guard_administrative_mutations.sql, supabase/migrations/20261208003000_require_read_committed_admin_changes.sql, supabase/tests/admin_safeguards.sql, backend/src/db/queries/users.ts, backend/src/controllers/usersController.ts, backend/src/services/usersService.ts, backend/src/routes/users/index.ts, backend/src/schemas/users.ts, backend/src/tests/users/users.me.test.ts, frontend/src/components/profile/DeleteAccountForm.tsx, frontend/src/app/user_profile/page.tsx, frontend/src/lib/api/users.ts, frontend/tests/auth/delete-account.spec.ts, supabase/migrations/20261208002000_delete_own_account.sql, supabase/tests/account_deletion.sql, frontend/src/contexts/AuthContext.tsx, frontend/src/types/auth.ts, backend/src/routes/admin/index.ts, supabase/migrations/20261228020000_allow_comment_audit_actions.sql

## Current view

[Signup access](signup-access.md) uses the existing admin middleware and an additional transaction-scoped role and session check. Registration changes and their audit records commit together. Only administrators can read approval addresses.

PATCH /api/admin/comments/:commentId/status rechecks the active admin in SQL. Only changes record comment_hidden or comment_published with actor and comment UUIDs in the same statement. Repeating a status creates no event.

The profile’s “Share feedback” link is available to ordinary accounts. It grants no administrative access or review capability.

Successful administrative post deletions and actual role changes write a durable audit row in the same PostgreSQL statement. Rows contain only action, internal actor and target UUIDs, and time. The runtime role can insert the three supplied columns. It cannot read or rewrite the journal. There is no public audit endpoint. Hosted operators still need to decide retention and authorize restricted read access before operational use.

PostgreSQL serializes role mutations and user deletion through a transaction-scoped lock. The guard rejects demotion or deletion of the last administrator, including database writers other than Express. The follow-up migration rejects administrator demotion and deletion at REPEATABLE READ and SERIALIZABLE because the guard needs a fresh snapshot after it acquires the lock. Use READ COMMITTED for administrator removal, including account deletion. PostgreSQL treats READ UNCOMMITTED as READ COMMITTED. Runtime controller authorization still loads current session state and verifies the database role.

Apply the safeguards migration after the session and signup migrations and before deploying the updated backend. Run the disposable checks for audit access, guard behavior, and concurrent demotions before changing hosted configuration.

The owner deletion function takes the same transaction lock before locking the account row. The last administrator cannot delete their own account, and a denied operation rolls back remembrance changes.

## Lessons
