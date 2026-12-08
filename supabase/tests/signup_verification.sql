\set ON_ERROR_STOP on
BEGIN;
SET LOCAL ROLE moriah_app;

DO $$
DECLARE
    mailbox text := 'verification@example.invalid';
    affected integer;
BEGIN
    INSERT INTO public.signup_email_challenges VALUES (mailbox, repeat('a', 64), now() - interval '1 second');
    DELETE FROM public.signup_email_challenges
        WHERE email = mailbox AND token_hash = repeat('a', 64) AND expires_at > now();
    IF FOUND THEN RAISE EXCEPTION 'Expired challenge was redeemable'; END IF;

    UPDATE public.signup_email_challenges SET expires_at = now() + interval '30 minutes' WHERE email = mailbox;
    DELETE FROM public.signup_email_challenges
        WHERE email = 'other@example.invalid' AND token_hash = repeat('a', 64) AND expires_at > now();
    IF FOUND THEN RAISE EXCEPTION 'Challenge was not bound to mailbox'; END IF;

    WITH verified AS (
        DELETE FROM public.signup_email_challenges
        WHERE email = mailbox AND token_hash = repeat('a', 64) AND expires_at > now()
        RETURNING email
    )
    INSERT INTO public.users (email, password, display_name, terms_accepted_at, terms_version, age_attested_at)
        SELECT email, 'synthetic hash', 'Synthetic', now(), 'synthetic', now() FROM verified;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 THEN RAISE EXCEPTION 'Verified signup did not create exactly one account'; END IF;

    DELETE FROM public.signup_email_challenges
        WHERE email = mailbox AND token_hash = repeat('a', 64) AND expires_at > now();
    IF FOUND THEN RAISE EXCEPTION 'Challenge was redeemable twice'; END IF;

    IF EXISTS (
        SELECT FROM pg_roles
        WHERE rolname IN ('anon', 'authenticated', 'service_role')
          AND has_table_privilege(oid, 'public.signup_email_challenges', 'SELECT')
    )
    THEN RAISE EXCEPTION 'Client role has access to signup challenges'; END IF;
END
$$;

ROLLBACK;
