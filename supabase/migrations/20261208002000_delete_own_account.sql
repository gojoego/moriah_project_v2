BEGIN;

CREATE FUNCTION public.delete_application_account(account_id uuid, expected_session uuid, preserve_published boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STRICT
SET search_path = pg_catalog
AS $$
DECLARE
    mailbox text;
BEGIN
    -- Match the last-administrator guard's lock order before locking the account row.
    PERFORM pg_advisory_xact_lock(164231, 7);

    SELECT email INTO mailbox
    FROM public.users
    WHERE id = account_id AND session_version = expected_session
    FOR UPDATE;
    IF NOT FOUND THEN RETURN false; END IF;

    DELETE FROM public.posts
    WHERE author_id = account_id AND (NOT preserve_published OR status <> 'published');
    DELETE FROM public.signup_email_challenges WHERE email = mailbox;
    -- For preserved posts the existing FK clears author_id. The admin guard also
    -- runs here and rolls the entire operation back if this is the last admin.
    DELETE FROM public.users WHERE id = account_id;
    RETURN true;
END
$$;

REVOKE ALL ON FUNCTION public.delete_application_account(uuid, uuid, boolean) FROM PUBLIC, moriah_app;
DO $$
DECLARE
    api_role name;
BEGIN
    FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
    LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION public.delete_application_account(uuid, uuid, boolean) FROM %I', api_role);
    END LOOP;
END
$$;
GRANT EXECUTE ON FUNCTION public.delete_application_account(uuid, uuid, boolean) TO moriah_app;

COMMIT;
