\set ON_ERROR_STOP on
BEGIN;
-- The last-administrator guard must not interfere with this fixture's role changes.
INSERT INTO public.users (email, password, display_name, role)
    VALUES ('session-admin@example.invalid', 'synthetic hash', 'Fixture admin', 'admin');
SET LOCAL ROLE moriah_app;
DO $$
DECLARE
    account_id uuid;
    initial_version uuid;
    reset_version uuid;
    demoted_version uuid;
    logout_version uuid;
BEGIN
    INSERT INTO public.users (email, password, display_name)
        VALUES ('sessions@example.invalid', 'synthetic hash', 'Synthetic')
        RETURNING id, session_version INTO STRICT account_id, initial_version;

    UPDATE public.users SET display_name = 'Synthetic edit' WHERE id = account_id;
    IF (SELECT session_version FROM public.users WHERE id = account_id) <> initial_version THEN
        RAISE EXCEPTION 'Profile edits must preserve sessions';
    END IF;

    UPDATE public.users SET password = 'synthetic reset hash' WHERE id = account_id
        RETURNING session_version INTO STRICT reset_version;
    IF reset_version = initial_version THEN RAISE EXCEPTION 'Password update failed to revoke'; END IF;

    UPDATE public.users SET role = 'admin' WHERE id = account_id;
    UPDATE public.users SET role = 'user' WHERE id = account_id
        RETURNING session_version INTO STRICT demoted_version;
    IF demoted_version = reset_version THEN RAISE EXCEPTION 'Role change failed to revoke'; END IF;

    UPDATE public.users SET session_version = gen_random_uuid()
        WHERE id = account_id AND session_version = reset_version;
    IF FOUND THEN RAISE EXCEPTION 'Stale logout revoked a newer generation'; END IF;

    UPDATE public.users SET session_version = gen_random_uuid()
        WHERE id = account_id AND session_version = demoted_version
        RETURNING session_version INTO STRICT logout_version;
    IF logout_version = demoted_version THEN RAISE EXCEPTION 'Logout failed to revoke'; END IF;
END
$$;
ROLLBACK;
