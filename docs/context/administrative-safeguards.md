# Administrative safeguards

Covers: backend/src/db/queries/admin.ts, backend/src/controllers/adminController.ts, backend/src/services/adminService.ts, backend/src/tests/admin/admin.auth.test.ts, supabase/migrations/20261208001000_guard_administrative_mutations.sql, supabase/tests/admin_safeguards.sql

## Current view

Successful administrative post deletions and actual role changes write a durable audit row in the same PostgreSQL statement. Rows contain only action, internal actor and target UUIDs, and time. The runtime role can insert the three supplied columns. It cannot read or rewrite the journal. There is no public audit endpoint. Hosted operators still need to decide retention and authorize restricted read access before operational use.

PostgreSQL serializes role mutations and user deletion through a transaction-scoped lock. The guard rejects demotion or deletion of the last administrator, including database writers other than Express. Admin role changes use read committed or serializable transactions. Runtime controller authorization still loads current session state and verifies the database role.

Apply the safeguards migration after the session and signup migrations and before deploying the updated backend. Run the disposable checks for audit access, guard behavior, and concurrent demotions before changing hosted configuration.

## Lessons
