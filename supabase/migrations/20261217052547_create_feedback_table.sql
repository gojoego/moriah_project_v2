
BEGIN;

CREATE TABLE public.feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    category TEXT NOT NULL
        CHECK (category IN (
            'feature_request',
            'bug_report',
            'design_usability',
            'accessibility',
            'resource_guide',
            'general'
        )),

    message TEXT NOT NULL
        CHECK (char_length(btrim(message)) BETWEEN 10 AND 2000),

    contact_email TEXT,

    contact_consent BOOLEAN NOT NULL DEFAULT false,

    status TEXT NOT NULL DEFAULT 'new'
        CHECK (status IN (
            'new',
            'reviewed',
            'resolved'
        )),

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT feedback_contact_check CHECK (
        (contact_consent = false AND contact_email IS NULL)
        OR
        (contact_consent = true AND contact_email IS NOT NULL)
    )
);

CREATE INDEX feedback_user_id_idx
    ON public.feedback(user_id);

-- Enable row-level security.
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

-- Remove existing table grants.
REVOKE ALL PRIVILEGES ON TABLE public.feedback FROM PUBLIC;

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
            'REVOKE ALL PRIVILEGES ON TABLE public.feedback FROM %I',
            target
        );
    END LOOP;
END
$$;

-- Allow the application to submit feedback.
GRANT INSERT (
    user_id,
    category,
    message,
    contact_email,
    contact_consent
) ON public.feedback TO moriah_app;

-- Express handles end-user authentication.
CREATE POLICY moriah_app_feedback_insert
    ON public.feedback
    FOR INSERT
    TO moriah_app
    WITH CHECK (true);

COMMIT;
