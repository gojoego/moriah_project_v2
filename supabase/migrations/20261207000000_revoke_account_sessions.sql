BEGIN;

ALTER TABLE public.users
    ADD COLUMN session_version uuid NOT NULL DEFAULT gen_random_uuid();

CREATE FUNCTION public.rotate_account_session_version() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
BEGIN
    IF OLD.password IS DISTINCT FROM NEW.password OR OLD.role IS DISTINCT FROM NEW.role THEN
        NEW.session_version := gen_random_uuid();
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.rotate_account_session_version() FROM PUBLIC;

CREATE TRIGGER rotate_account_session_version
    BEFORE UPDATE OF password, role ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.rotate_account_session_version();

GRANT SELECT (session_version), UPDATE (session_version) ON public.users TO moriah_app;

COMMIT;
