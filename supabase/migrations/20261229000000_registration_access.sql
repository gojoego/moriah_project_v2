BEGIN;

CREATE TABLE public.registration_settings (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    mode text NOT NULL DEFAULT 'invite_only' CHECK (mode IN ('open', 'invite_only', 'closed'))
);
CREATE UNIQUE INDEX registration_singleton ON public.registration_settings ((true));
INSERT INTO public.registration_settings DEFAULT VALUES;

CREATE TABLE public.signup_allowlist (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE CHECK (
        email = lower(btrim(email)) AND length(email) <= 254
        AND email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'
    )
);

ALTER TABLE public.registration_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.signup_allowlist ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.registration_settings, public.signup_allowlist FROM PUBLIC, moriah_app;
DO $$
DECLARE
    api_role name;
BEGIN
    FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
    LOOP
        EXECUTE format('REVOKE ALL ON public.registration_settings, public.signup_allowlist FROM %I', api_role);
    END LOOP;
END
$$;

GRANT SELECT, UPDATE (mode) ON public.registration_settings TO moriah_app;
GRANT SELECT, INSERT (email), DELETE ON public.signup_allowlist TO moriah_app;
CREATE POLICY registration_runtime ON public.registration_settings TO moriah_app USING (true) WITH CHECK (true);
CREATE POLICY allowlist_runtime ON public.signup_allowlist TO moriah_app USING (true) WITH CHECK (true);

-- Expire affected codes permanently, even if access is later restored.
CREATE FUNCTION public.invalidate_signup_codes() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        IF (SELECT mode FROM public.registration_settings FOR UPDATE) = 'invite_only' THEN
            DELETE FROM public.signup_email_challenges WHERE email = OLD.email;
        END IF;
    ELSIF NEW.mode = 'closed' THEN
        DELETE FROM public.signup_email_challenges;
    ELSIF NEW.mode = 'invite_only' THEN
        DELETE FROM public.signup_email_challenges c
        WHERE NOT EXISTS (SELECT FROM public.signup_allowlist a WHERE a.email = c.email);
    END IF;
    RETURN NULL;
END
$$;
REVOKE ALL ON FUNCTION public.invalidate_signup_codes() FROM PUBLIC;
CREATE TRIGGER restrict_signup_mode AFTER UPDATE OF mode ON public.registration_settings
    FOR EACH ROW WHEN (OLD.mode IS DISTINCT FROM NEW.mode) EXECUTE FUNCTION public.invalidate_signup_codes();
CREATE TRIGGER revoke_signup_invitation AFTER DELETE ON public.signup_allowlist
    FOR EACH ROW EXECUTE FUNCTION public.invalidate_signup_codes();

ALTER TABLE public.admin_audit_events
    DROP CONSTRAINT admin_audit_events_action_check,
    ADD CONSTRAINT admin_audit_events_action_check CHECK (
        action IN ('post_deleted', 'role_promoted', 'role_demoted', 'comment_hidden', 'comment_published',
                   'registration_open', 'registration_invite_only', 'registration_closed',
                   'signup_email_added', 'signup_email_removed')
    );

COMMIT;
