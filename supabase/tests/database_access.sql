-- Run as postgres only on a disposable database after applying all migrations.
\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
    api_role text;
    app_table text;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
        FOREACH app_table IN ARRAY ARRAY['public.users', 'public.posts', 'public.resources'] LOOP
            IF has_table_privilege(api_role, app_table, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
               OR has_any_column_privilege(api_role, app_table, 'SELECT,INSERT,UPDATE,REFERENCES') THEN
                RAISE EXCEPTION 'Unexpected privileges on % for %', app_table, api_role;
            END IF;
        END LOOP;
    END LOOP;
    IF EXISTS (
        SELECT FROM pg_roles r WHERE r.rolname = 'moriah_app'
          AND (r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication OR r.rolinherit OR r.rolbypassrls
               OR EXISTS (SELECT FROM pg_auth_members m WHERE m.member = r.oid))
    ) THEN
        RAISE EXCEPTION 'Runtime role is elevated';
    END IF;
END
$$;

CREATE TABLE public.ma004_acl_fixture (id integer);
CREATE SEQUENCE public.ma004_sequence_fixture;
CREATE FUNCTION public.ma004_function_fixture() RETURNS integer LANGUAGE sql AS 'SELECT 1';

DO $$
DECLARE api_role text;
BEGIN
    FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
        IF has_table_privilege(api_role, 'public.ma004_acl_fixture', 'SELECT,INSERT,UPDATE,DELETE')
           OR has_sequence_privilege(api_role, 'public.ma004_sequence_fixture', 'USAGE,SELECT,UPDATE') THEN
            RAISE EXCEPTION 'Future relation received unintended privileges for %', api_role;
        END IF;
    END LOOP;
    IF EXISTS (
        SELECT FROM pg_proc p
        CROSS JOIN LATERAL aclexplode(p.proacl) a
        JOIN pg_roles r ON r.oid = a.grantee
        WHERE p.oid = 'public.ma004_function_fixture()'::regprocedure
          AND r.rolname IN ('anon', 'authenticated', 'service_role')
    ) THEN
        RAISE EXCEPTION 'Future function received an explicit API grant';
    END IF;
END
$$;
-- The global PostgreSQL PUBLIC EXECUTE default cannot be removed per schema.
REVOKE EXECUTE ON FUNCTION public.ma004_function_fixture() FROM PUBLIC;
DO $$ BEGIN
    IF has_function_privilege('anon', 'public.ma004_function_fixture()', 'EXECUTE') THEN
        RAISE EXCEPTION 'Explicit function revocation did not take effect';
    END IF;
END $$;

SET LOCAL ROLE moriah_app;
DO $$
DECLARE
    actor_id uuid;
    post_id uuid;
    ignored uuid;
    denial text;
BEGIN
    INSERT INTO public.users (email, display_name, password, terms_accepted_at, terms_version, age_attested_at)
        VALUES ('ma004@example.invalid', 'Synthetic', 'synthetic fixture hash', now(), 'synthetic', now())
        RETURNING id INTO STRICT actor_id;
    SELECT id INTO STRICT ignored FROM public.users WHERE email = 'ma004@example.invalid' AND password IS NOT NULL;
    UPDATE public.users SET display_name = 'Synthetic edit', updated_at = now(), role = 'moderator'
        WHERE id = actor_id RETURNING id INTO STRICT ignored;
    UPDATE public.users SET password_reset_token_hash = 'synthetic digest', password_reset_expires_at = now() + interval '1 hour'
        WHERE id = actor_id RETURNING id INTO STRICT ignored;
    UPDATE public.users SET password = 'synthetic replacement hash', password_reset_token_hash = NULL,
        password_reset_expires_at = NULL
        WHERE password_reset_token_hash = 'synthetic digest' AND password_reset_expires_at > now()
        RETURNING id INTO STRICT ignored;
    INSERT INTO public.posts (author_id, deceased_name, content, background)
        VALUES (actor_id, 'Synthetic', 'Synthetic post', '') RETURNING id INTO STRICT post_id;
    PERFORM p.id, u.display_name FROM public.posts p JOIN public.users u ON u.id = p.author_id
        WHERE p.id = post_id AND p.status = 'published';
    IF NOT FOUND THEN RAISE EXCEPTION 'Cannot read own synthetic published post'; END IF;
    UPDATE public.posts SET content = 'Synthetic edit' WHERE id = post_id AND author_id = actor_id
        RETURNING id INTO STRICT ignored;
    DELETE FROM public.posts WHERE id = post_id RETURNING id INTO STRICT ignored;
    PERFORM COUNT(*) FROM public.users;
    PERFORM COUNT(*) FROM public.posts;
    PERFORM id, name, description, url, category, resource_type, audience, format, location_scope,
        tags, is_active, created_at, updated_at FROM public.resources WHERE is_active;

    FOREACH denial IN ARRAY ARRAY[
        'DELETE FROM public.users WHERE false',
        'UPDATE public.posts SET status = status WHERE false',
        'UPDATE public.posts SET author_id = author_id WHERE false',
        'UPDATE public.resources SET is_active = is_active WHERE false',
        'SELECT terms_version FROM public.users',
        'CREATE TABLE public.ma004_forbidden (id integer)',
        'ALTER TABLE public.posts ADD COLUMN ma004_forbidden integer',
        'DROP TABLE public.posts',
        'CREATE ROLE ma004_forbidden'
    ] LOOP
        BEGIN
            EXECUTE denial;
            RAISE EXCEPTION 'Runtime role unexpectedly permitted: %', denial;
        EXCEPTION WHEN insufficient_privilege THEN
            NULL;
        END;
    END LOOP;

    PERFORM set_config('row_security', 'off', true);
    BEGIN
        PERFORM id FROM public.posts;
        RAISE EXCEPTION 'Runtime role bypassed RLS';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
END
$$;
ROLLBACK;
