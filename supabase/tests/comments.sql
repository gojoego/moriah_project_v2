\set ON_ERROR_STOP on
BEGIN;

INSERT INTO public.users (id, display_name, email, password, session_version) VALUES
    ('11000000-0000-4000-8000-000000000001', 'Owner', 'owner@example.invalid', 'synthetic', '21000000-0000-4000-8000-000000000001'),
    ('11000000-0000-4000-8000-000000000002', 'Reader', 'reader@example.invalid', 'synthetic', '21000000-0000-4000-8000-000000000002');

INSERT INTO public.posts (id, author_id, deceased_name, content) VALUES
    ('31000000-0000-4000-8000-000000000001', '11000000-0000-4000-8000-000000000001', 'Preserved', 'Synthetic'),
    ('31000000-0000-4000-8000-000000000002', '11000000-0000-4000-8000-000000000002', 'Deleted', 'Synthetic');

SET LOCAL ROLE moriah_app;
DO $$
DECLARE
    owner_id uuid := '11000000-0000-4000-8000-000000000001';
    reader_id uuid := '11000000-0000-4000-8000-000000000002';
    preserved uuid := '31000000-0000-4000-8000-000000000001';
    removed uuid := '31000000-0000-4000-8000-000000000002';
    bad_content text;
BEGIN
    IF NOT row_security_active('public.comments')
        OR has_table_privilege('public.comments','INSERT,UPDATE,TRUNCATE,TRIGGER')
        OR has_any_column_privilege('public.comments','REFERENCES')
        OR EXISTS (
            SELECT FROM pg_attribute WHERE attrelid = 'public.comments'::regclass
              AND attnum > 0 AND NOT attisdropped AND (
                  has_column_privilege('public.comments',attnum,'INSERT') <> (attname IN ('author_id','post_id','content'))
                  OR has_column_privilege('public.comments',attnum,'UPDATE') <> (attname = 'status')
              )
        )
        OR EXISTS (
            SELECT FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role')
              AND (has_any_column_privilege(oid,'public.comments','SELECT,UPDATE,INSERT,REFERENCES')
                   OR has_table_privilege(oid,'public.comments','DELETE,TRUNCATE,TRIGGER'))
        )
    THEN RAISE EXCEPTION 'Unexpected comment access'; END IF;

    FOREACH bad_content IN ARRAY ARRAY['', '    ', repeat('x',2001)] LOOP
        BEGIN
            INSERT INTO public.comments (post_id, author_id, content) VALUES (preserved, reader_id, bad_content);
            RAISE EXCEPTION 'Invalid content accepted';
        EXCEPTION WHEN check_violation THEN NULL;
        END;
    END LOOP;

    INSERT INTO public.comments (post_id, author_id, content) VALUES
        (preserved, owner_id, 'x'), (preserved, reader_id, repeat('y',2000)), (removed, reader_id, 'cascade');
    BEGIN
        UPDATE public.comments SET status = 'draft' WHERE post_id = preserved;
        RAISE EXCEPTION 'Invalid status accepted';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    DELETE FROM public.posts WHERE id = removed;
    IF EXISTS (SELECT FROM public.comments WHERE post_id = removed)
    THEN RAISE EXCEPTION 'Post deletion did not cascade'; END IF;

    IF NOT public.delete_application_account(owner_id,'21000000-0000-4000-8000-000000000001',true)
    THEN RAISE EXCEPTION 'Account deletion failed'; END IF;
    IF NOT EXISTS (SELECT FROM public.posts WHERE id = preserved AND author_id IS NULL)
       OR EXISTS (SELECT FROM public.comments WHERE author_id = owner_id)
       OR NOT EXISTS (SELECT FROM public.comments WHERE post_id = preserved AND author_id = reader_id AND status = 'published')
    THEN RAISE EXCEPTION 'Anonymous preservation or comment cascade failed'; END IF;
END $$;

ROLLBACK;
