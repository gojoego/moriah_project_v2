BEGIN;

ALTER TABLE public.admin_audit_events
    DROP CONSTRAINT admin_audit_events_action_check,
    ADD CONSTRAINT admin_audit_events_action_check CHECK (
        action IN ('post_deleted', 'role_promoted', 'role_demoted', 'comment_hidden', 'comment_published')
    );

COMMIT;
