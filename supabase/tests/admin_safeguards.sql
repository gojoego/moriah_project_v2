\set ON_ERROR_STOP on
BEGIN;

INSERT INTO public.users (id, email, password, display_name, role) VALUES
    ('10000000-0000-4000-8000-000000000001', 'synthetic-admin1@example.invalid', 'synthetic', 'One', 'admin'),
    ('10000000-0000-4000-8000-000000000002', 'synthetic-admin2@example.invalid', 'synthetic', 'Two', 'admin');

UPDATE public.users SET role = 'user' WHERE id = '10000000-0000-4000-8000-000000000001';

DO $$
BEGIN
    BEGIN
        DELETE FROM public.users WHERE id = '10000000-0000-4000-8000-000000000002';
        RAISE EXCEPTION 'Deleting the last administrator succeeded';
    EXCEPTION WHEN check_violation THEN
        NULL;
    END;
END
$$;

SET LOCAL ROLE moriah_app;
DO $$
BEGIN
    BEGIN
        UPDATE public.users SET role = 'user' WHERE id = '10000000-0000-4000-8000-000000000002';
        RAISE EXCEPTION 'Demoting the last administrator succeeded';
    EXCEPTION WHEN check_violation THEN
        NULL;
    END;
END
$$;

INSERT INTO public.admin_audit_events (actor_id, target_id, action) VALUES
    ('10000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'role_demoted');

DO $$
BEGIN
    BEGIN
        PERFORM * FROM public.admin_audit_events;
        RAISE EXCEPTION 'Runtime can read audit data';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
    BEGIN
        DELETE FROM public.admin_audit_events;
        RAISE EXCEPTION 'Runtime can rewrite audit history';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
END
$$;

RESET ROLE;
DO $$
BEGIN
    IF (SELECT array_agg(column_name::text ORDER BY column_name) FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'admin_audit_events')
        <> ARRAY['action', 'actor_id', 'occurred_at', 'target_id']
    THEN RAISE EXCEPTION 'Unexpected audit payload columns'; END IF;
END
$$;

ROLLBACK;

\echo Checking fixed-snapshot isolation
BEGIN ISOLATION LEVEL REPEATABLE READ;
INSERT INTO public.users (id, email, password, display_name, role) VALUES
    ('10000000-0000-4000-8000-000000000001', 'synthetic-admin1@example.invalid', 'synthetic', 'One', 'admin'),
    ('10000000-0000-4000-8000-000000000002', 'synthetic-admin2@example.invalid', 'synthetic', 'Two', 'admin');
DO $$
BEGIN
    BEGIN
        UPDATE public.users SET role = 'user' WHERE id = '10000000-0000-4000-8000-000000000001';
        RAISE EXCEPTION 'REPEATABLE READ allowed administrator demotion';
    EXCEPTION WHEN feature_not_supported THEN NULL;
    END;
END
$$;
ROLLBACK;

BEGIN ISOLATION LEVEL SERIALIZABLE;
INSERT INTO public.users (id, email, password, display_name, role) VALUES
    ('10000000-0000-4000-8000-000000000001', 'synthetic-admin1@example.invalid', 'synthetic', 'One', 'admin'),
    ('10000000-0000-4000-8000-000000000002', 'synthetic-admin2@example.invalid', 'synthetic', 'Two', 'admin');
DO $$
BEGIN
    BEGIN
        DELETE FROM public.users WHERE id = '10000000-0000-4000-8000-000000000001';
        RAISE EXCEPTION 'SERIALIZABLE allowed administrator deletion';
    EXCEPTION WHEN feature_not_supported THEN NULL;
    END;
END
$$;
ROLLBACK;
