\set ON_ERROR_STOP on
BEGIN;

INSERT INTO public.users (id, email, password, display_name, role, session_version) VALUES
    ('30000000-0000-4000-8000-000000000001', 'preserve@example.invalid', 'synthetic', 'Preserve', 'user', '40000000-0000-4000-8000-000000000001'),
    ('30000000-0000-4000-8000-000000000002', 'delete@example.invalid', 'synthetic', 'Delete', 'user', '40000000-0000-4000-8000-000000000002'),
    ('30000000-0000-4000-8000-000000000003', 'admin@example.invalid', 'synthetic', 'Admin', 'admin', '40000000-0000-4000-8000-000000000003');

INSERT INTO public.posts (author_id, deceased_name, content, status) VALUES
    ('30000000-0000-4000-8000-000000000001', 'Preserve published', 'Synthetic', 'published'),
    ('30000000-0000-4000-8000-000000000001', 'Preserve draft', 'Synthetic', 'draft'),
    ('30000000-0000-4000-8000-000000000001', 'Preserve hidden', 'Synthetic', 'hidden'),
    ('30000000-0000-4000-8000-000000000002', 'Delete published', 'Synthetic', 'published'),
    ('30000000-0000-4000-8000-000000000002', 'Delete draft', 'Synthetic', 'draft'),
    ('30000000-0000-4000-8000-000000000002', 'Delete hidden', 'Synthetic', 'hidden'),
    ('30000000-0000-4000-8000-000000000003', 'Admin content', 'Synthetic', 'published');

SET LOCAL ROLE moriah_app;
DO $$
BEGIN
    IF public.delete_application_account('30000000-0000-4000-8000-000000000001',
        '40000000-0000-4000-8000-000000000002', true)
    THEN RAISE EXCEPTION 'A stale or unrelated session deleted an account'; END IF;

    IF NOT public.delete_application_account('30000000-0000-4000-8000-000000000001',
        '40000000-0000-4000-8000-000000000001', true)
    THEN RAISE EXCEPTION 'Preservation failed'; END IF;

    IF NOT public.delete_application_account('30000000-0000-4000-8000-000000000002',
        '40000000-0000-4000-8000-000000000002', false)
    THEN RAISE EXCEPTION 'Deletion failed'; END IF;

    IF EXISTS (SELECT FROM public.users WHERE email IN ('preserve@example.invalid', 'delete@example.invalid'))
        OR NOT EXISTS (SELECT FROM public.posts WHERE deceased_name = 'Preserve published'
            AND status = 'published' AND author_id IS NULL)
        OR EXISTS (SELECT FROM public.posts WHERE deceased_name IN (
            'Preserve draft', 'Preserve hidden', 'Delete published', 'Delete draft', 'Delete hidden'))
    THEN RAISE EXCEPTION 'Account retention choices were not honored'; END IF;

    BEGIN
        PERFORM public.delete_application_account('30000000-0000-4000-8000-000000000003',
            '40000000-0000-4000-8000-000000000003', false);
        RAISE EXCEPTION 'The last administrator was deleted';
    EXCEPTION WHEN check_violation THEN
        IF NOT EXISTS (SELECT FROM public.posts WHERE deceased_name = 'Admin content')
        THEN RAISE EXCEPTION 'Guard failed to roll back post removal'; END IF;
    END;
END
$$;

RESET ROLE;
DO $$
BEGIN
    IF has_table_privilege('moriah_app', 'public.users', 'DELETE')
        OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
            AND has_function_privilege(oid, 'public.delete_application_account(uuid,uuid,boolean)', 'EXECUTE'))
    THEN RAISE EXCEPTION 'Account deletion permissions are too broad'; END IF;
END
$$;

ROLLBACK;
