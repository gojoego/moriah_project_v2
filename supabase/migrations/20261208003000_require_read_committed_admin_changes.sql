BEGIN;

CREATE OR REPLACE FUNCTION public.require_remaining_administrator() RETURNS trigger
    LANGUAGE plpgsql SET search_path = pg_catalog
AS $$
BEGIN
    IF OLD.role = 'admin' AND (TG_OP = 'DELETE' OR NEW.role IS DISTINCT FROM OLD.role) THEN
        -- The advisory lock serializes writers. The guard must then read a fresh snapshot.
        -- PostgreSQL implements READ UNCOMMITTED as READ COMMITTED.
        IF current_setting('transaction_isolation') NOT IN ('read committed', 'read uncommitted') THEN
            RAISE feature_not_supported USING MESSAGE = 'Administrator removal requires read committed isolation';
        END IF;
        IF NOT EXISTS (SELECT 1 FROM public.users WHERE role = 'admin' AND id <> OLD.id) THEN
            RAISE check_violation USING CONSTRAINT = 'last_administrator', MESSAGE = 'At least one administrator is required';
        END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END
$$;

COMMIT;
