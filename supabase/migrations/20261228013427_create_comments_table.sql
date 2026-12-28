BEGIN;

CREATE TABLE public.comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    post_id UUID NOT NULL
        REFERENCES public.posts(id)
        ON DELETE CASCADE,

    author_id UUID NOT NULL
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    content TEXT NOT NULL
        CHECK (char_length(btrim(content)) BETWEEN 1 AND 2000),

    status TEXT NOT NULL DEFAULT 'published'
        CHECK (status IN (
            'published',
            'hidden'
        )),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX comments_post_id_created_at_idx
    ON public.comments(post_id, created_at, id);

CREATE INDEX comments_author_id_idx
    ON public.comments(author_id);

-- Enable row-level security.
ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;

-- Remove existing table grants.
REVOKE ALL PRIVILEGES ON TABLE public.comments FROM PUBLIC;

DO $$
DECLARE
    target text;
BEGIN
    FOR target IN
        SELECT rolname FROM pg_roles
        WHERE rolname IN (
            'anon',
            'authenticated',
            'service_role',
            'moriah_app'
        )
    LOOP
        EXECUTE format(
            'REVOKE ALL PRIVILEGES ON TABLE public.comments FROM %I',
            target
        );
    END LOOP;
END
$$;

-- Grant only the permissions required by the application.
GRANT SELECT, DELETE
    ON public.comments TO moriah_app;

GRANT INSERT (
    post_id,
    author_id,
    content
) ON public.comments TO moriah_app;

GRANT UPDATE (status)
    ON public.comments TO moriah_app;

-- Express handles end-user authentication and authorization.
CREATE POLICY moriah_app_comments_select
    ON public.comments
    FOR SELECT
    TO moriah_app
    USING (true);

CREATE POLICY moriah_app_comments_insert
    ON public.comments
    FOR INSERT
    TO moriah_app
    WITH CHECK (true);

CREATE POLICY moriah_app_comments_update
    ON public.comments
    FOR UPDATE
    TO moriah_app
    USING (true)
    WITH CHECK (true);

CREATE POLICY moriah_app_comments_delete
    ON public.comments
    FOR DELETE
    TO moriah_app
    USING (true);

COMMIT;