BEGIN;

CREATE TABLE public.signup_email_challenges (
    email text PRIMARY KEY,
    token_hash text NOT NULL,
    expires_at timestamptz NOT NULL
);

ALTER TABLE public.signup_email_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.signup_email_challenges FROM PUBLIC, moriah_app;

DO $$
DECLARE
    api_role name;
BEGIN
    FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
    LOOP
        EXECUTE format('REVOKE ALL ON public.signup_email_challenges FROM %I', api_role);
    END LOOP;
END
$$;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.signup_email_challenges TO moriah_app;
CREATE POLICY signup_email_challenges_runtime ON public.signup_email_challenges
    TO moriah_app USING (true) WITH CHECK (true);

COMMIT;
