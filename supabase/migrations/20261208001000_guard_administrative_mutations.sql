BEGIN;

CREATE TABLE public.admin_audit_events (
    actor_id uuid NOT NULL,
    target_id uuid NOT NULL,
    action text NOT NULL CHECK (action IN ('post_deleted', 'role_promoted', 'role_demoted')),
    occurred_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_audit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_audit_events FROM PUBLIC, moriah_app;

DO $$
DECLARE
    api_role name;
BEGIN
    FOR api_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
    LOOP
        EXECUTE format('REVOKE ALL ON public.admin_audit_events FROM %I', api_role);
    END LOOP;
END
$$;

GRANT INSERT (actor_id, target_id, action) ON public.admin_audit_events TO moriah_app;
CREATE POLICY admin_audit_runtime_insert ON public.admin_audit_events
    FOR INSERT TO moriah_app WITH CHECK (true);

CREATE FUNCTION public.serialize_administrator_changes() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(164231, 7);
    RETURN NULL;
END
$$;

CREATE FUNCTION public.require_remaining_administrator() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
BEGIN
    IF OLD.role = 'admin' AND (TG_OP = 'DELETE' OR NEW.role IS DISTINCT FROM OLD.role) THEN
        -- Read committed refreshes the guard query after acquiring the statement lock.
        -- Serializable also catches conflicting snapshots. Repeatable read cannot.
        IF current_setting('transaction_isolation') = 'repeatable read' THEN
            RAISE EXCEPTION 'Administrator changes require read committed or serializable isolation';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM public.users WHERE role = 'admin' AND id <> OLD.id) THEN
            RAISE check_violation USING CONSTRAINT = 'last_administrator', MESSAGE = 'At least one administrator is required';
        END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION public.serialize_administrator_changes() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.require_remaining_administrator() FROM PUBLIC;

CREATE TRIGGER serialize_administrator_changes BEFORE UPDATE OF role OR DELETE ON public.users
    FOR EACH STATEMENT EXECUTE FUNCTION public.serialize_administrator_changes();
CREATE TRIGGER require_remaining_administrator BEFORE UPDATE OF role OR DELETE ON public.users
    FOR EACH ROW EXECUTE FUNCTION public.require_remaining_administrator();

COMMIT;
