BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'moriah_app') THEN
        CREATE ROLE moriah_app NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB
            NOCREATEROLE NOREPLICATION NOBYPASSRLS;
    END IF;

    IF EXISTS (
        SELECT FROM pg_roles r
        WHERE r.rolname = 'moriah_app'
          AND (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication
               OR r.rolbypassrls OR r.rolinherit
               OR EXISTS (SELECT FROM pg_auth_members m WHERE m.member = r.oid)
               OR EXISTS (
                   SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                   WHERE c.relowner = r.oid AND n.nspname = 'public'
                     AND c.relname IN ('users', 'posts', 'resources')
               ))
    ) OR has_schema_privilege('moriah_app', 'public', 'CREATE')
      OR has_database_privilege('moriah_app', current_database(), 'CREATE') THEN
        RAISE EXCEPTION 'moriah_app has unexpected elevated privileges or ownership';
    END IF;
END
$$;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    target text;
    grantee text;
    table_name text;
    columns text;
BEGIN
    FOREACH target IN ARRAY ARRAY['anon', 'authenticated', 'service_role', 'moriah_app', 'PUBLIC'] LOOP
        -- Plain PostgreSQL test installations need not have Supabase roles.
        IF target <> 'PUBLIC' AND NOT EXISTS (SELECT FROM pg_roles WHERE rolname = target) THEN
            CONTINUE;
        END IF;
        grantee := CASE WHEN target = 'PUBLIC' THEN 'PUBLIC' ELSE quote_ident(target) END;
        EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.users, public.posts, public.resources FROM %s', grantee);

        -- Table-level REVOKE does not remove independently granted column ACLs.
        FOREACH table_name IN ARRAY ARRAY['users', 'posts', 'resources'] LOOP
            SELECT string_agg(quote_ident(a.attname), ', ' ORDER BY a.attnum)
              INTO columns
              FROM pg_attribute a
             WHERE a.attrelid = format('public.%I', table_name)::regclass
               AND a.attnum > 0 AND NOT a.attisdropped;
            EXECUTE format('REVOKE ALL PRIVILEGES (%s) ON TABLE public.%I FROM %s', columns, table_name, grantee);
        END LOOP;

        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM %s', grantee);
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM %s', grantee);
        EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM %s', grantee);

    END LOOP;

    FOR target IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role') LOOP
        IF EXISTS (
            SELECT FROM unnest(ARRAY['public.users', 'public.posts', 'public.resources']) AS t(name)
            WHERE has_table_privilege(target, t.name, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN')
               OR has_any_column_privilege(target, t.name, 'SELECT, INSERT, UPDATE, REFERENCES')
        ) THEN
            RAISE EXCEPTION 'Unexpected inherited application data privileges for %', target;
        END IF;
    END LOOP;
END
$$;

GRANT USAGE ON SCHEMA public TO moriah_app;
GRANT SELECT (id, display_name, email, role, created_at, password, password_reset_token_hash, password_reset_expires_at)
    ON public.users TO moriah_app;
GRANT INSERT (email, password, display_name, terms_accepted_at, terms_version, age_attested_at)
    ON public.users TO moriah_app;
GRANT UPDATE (password, password_reset_token_hash, password_reset_expires_at, display_name, updated_at, role)
    ON public.users TO moriah_app;
GRANT SELECT, DELETE ON public.posts TO moriah_app;
GRANT INSERT (author_id, deceased_name, background, content),
      UPDATE (deceased_name, background, content) ON public.posts TO moriah_app;
GRANT SELECT ON public.resources TO moriah_app;

-- A shared Express database identity has no end-user claims. Express retains
-- all account, publication and ownership checks. SQL grants limit operations.
DROP POLICY IF EXISTS moriah_app_users ON public.users;
CREATE POLICY moriah_app_users ON public.users TO moriah_app USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS moriah_app_posts ON public.posts;
CREATE POLICY moriah_app_posts ON public.posts TO moriah_app USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS moriah_app_resources ON public.resources;
CREATE POLICY moriah_app_resources ON public.resources FOR SELECT TO moriah_app USING (true);

COMMIT;
