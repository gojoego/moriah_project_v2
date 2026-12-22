\set ON_ERROR_STOP on
BEGIN;
INSERT INTO public.users (id, email, password, display_name, role, session_version)
VALUES ('51000000-0000-4000-8000-000000000001','feedback@example.invalid','synthetic','Feedback','user',
        '52000000-0000-4000-8000-000000000001');

SET LOCAL ROLE moriah_app;
DO $$
BEGIN
    IF NOT row_security_active('public.feedback')
       OR has_table_privilege('public.feedback','INSERT,DELETE,TRUNCATE,TRIGGER')
       OR has_any_column_privilege('public.feedback','SELECT,UPDATE,REFERENCES')
       OR EXISTS (
           SELECT FROM pg_attribute WHERE attrelid = 'public.feedback'::regclass
           AND attnum > 0 AND NOT attisdropped
           AND attname NOT IN ('user_id','category','message','contact_email','contact_consent')
           AND has_column_privilege('public.feedback',attnum,'INSERT')
       )
    THEN RAISE EXCEPTION 'Unexpected feedback privileges'; END IF;
END $$;

INSERT INTO public.feedback (user_id, category, message, contact_email, contact_consent)
VALUES ('51000000-0000-4000-8000-000000000001','general','Synthetic message',NULL,false);
RESET ROLE;
DO $$
BEGIN
    IF EXISTS (SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')
        AND (has_any_column_privilege(oid,'public.feedback','SELECT,UPDATE,INSERT,REFERENCES')
             OR has_table_privilege(oid,'public.feedback','DELETE,TRUNCATE,TRIGGER')))
    THEN RAISE EXCEPTION 'Unexpected API role access'; END IF;
    IF NOT EXISTS (SELECT FROM public.feedback WHERE user_id='51000000-0000-4000-8000-000000000001' AND status='new')
    THEN RAISE EXCEPTION 'Missing submission'; END IF;
END $$;

SET LOCAL ROLE moriah_app;
SELECT public.delete_application_account('51000000-0000-4000-8000-000000000001',
    '52000000-0000-4000-8000-000000000001',true);
RESET ROLE;
DO $$
BEGIN
    IF EXISTS (SELECT FROM public.feedback WHERE user_id='51000000-0000-4000-8000-000000000001')
    THEN RAISE EXCEPTION 'Feedback survived account deletion'; END IF;
END $$;
ROLLBACK;
