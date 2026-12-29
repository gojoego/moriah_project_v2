\set ON_ERROR_STOP on
BEGIN;
DO $$
DECLARE
    t regclass;
BEGIN
    FOREACH t IN ARRAY ARRAY['public.registration_settings'::regclass, 'public.signup_allowlist'::regclass] LOOP
        IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = t)
           OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')
                      AND (has_table_privilege(oid,t,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER,REFERENCES')
                      OR has_any_column_privilege(oid,t,'SELECT,UPDATE,INSERT,REFERENCES'))) THEN
            RAISE EXCEPTION 'Unexpected access on %', t;
        END IF;
    END LOOP;
    BEGIN
        INSERT INTO public.registration_settings DEFAULT VALUES;
        RAISE EXCEPTION 'Multiple policies allowed';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
END
$$;
SET LOCAL ROLE moriah_app;
DO $$
DECLARE
    invited text := 'invited@example.invalid';
    other text := 'other@example.invalid';
BEGIN
    IF (SELECT mode FROM public.registration_settings) IS DISTINCT FROM 'invite_only'
       OR EXISTS (SELECT FROM public.signup_allowlist)
       OR has_table_privilege('public.registration_settings','INSERT,DELETE,TRUNCATE')
       OR has_column_privilege('public.registration_settings','id','UPDATE')
       OR has_column_privilege('public.signup_allowlist','id','INSERT')
       OR has_table_privilege('public.signup_allowlist','UPDATE,TRUNCATE') THEN
        RAISE EXCEPTION 'Unsafe defaults or grants';
    END IF;
    BEGIN
        UPDATE public.registration_settings SET mode='bogus';
        RAISE EXCEPTION 'Unexpected mode accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    INSERT INTO public.signup_allowlist(email) VALUES (invited);
    BEGIN
        INSERT INTO public.signup_allowlist(email) VALUES (invited);
        RAISE EXCEPTION 'Duplicate accepted';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;
    BEGIN
        INSERT INTO public.signup_allowlist(email) VALUES (' Test@example.invalid ');
        RAISE EXCEPTION 'Unnormalized email accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    UPDATE public.registration_settings SET mode='open';
    INSERT INTO public.signup_email_challenges VALUES (invited,'a',now()),(other,'b',now());
    UPDATE public.registration_settings SET mode='invite_only';
    IF (SELECT count(*) FROM public.signup_email_challenges) <> 1
       OR NOT EXISTS (SELECT FROM public.signup_email_challenges WHERE email=invited) THEN
        RAISE EXCEPTION 'Wrong codes revoked';
    END IF;
    DELETE FROM public.signup_allowlist WHERE email=invited;
    IF EXISTS (SELECT FROM public.signup_email_challenges) THEN RAISE EXCEPTION 'Revoked code survived'; END IF;
    INSERT INTO public.signup_email_challenges VALUES (other,'c',now());
    UPDATE public.registration_settings SET mode='closed';
    IF EXISTS (SELECT FROM public.signup_email_challenges) THEN RAISE EXCEPTION 'Closed code survived'; END IF;
END
$$;
ROLLBACK;
