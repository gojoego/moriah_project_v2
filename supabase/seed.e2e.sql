INSERT INTO users (
    id,
    display_name,
    email,
    password,
    role
)
VALUES
    (
        '11111111-1111-1111-1111-111111111111',
        'Playwright Login User',
        'e2e-login@moriahproject.org',
        '$2b$10$l6NDd9f7/U0mwx1eVnMWGuXkxBgRHrUOkDShREEj3UAtDmv1hkd8W',
        'user'
    ),
    (
        '22222222-2222-2222-2222-222222222222',
        'Playwright Logout User',
        'e2e-logout@moriahproject.org',
        '$2b$10$l6NDd9f7/U0mwx1eVnMWGuXkxBgRHrUOkDShREEj3UAtDmv1hkd8W',
        'user'
    ),
    (
        '33333333-3333-3333-3333-333333333333',
        'Playwright Comments User',
        'e2e-comments@moriahproject.org',
        '$2b$10$l6NDd9f7/U0mwx1eVnMWGuXkxBgRHrUOkDShREEj3UAtDmv1hkd8W',
        'user'
    ),
    (
        '44444444-4444-4444-4444-444444444444',
        'Playwright Feedback User',
        'e2e-feedback@moriahproject.org',
        '$2b$10$l6NDd9f7/U0mwx1eVnMWGuXkxBgRHrUOkDShREEj3UAtDmv1hkd8W',
        'user'
    )
ON CONFLICT DO NOTHING;

-- A separate synthetic administrator keeps the member fixtures unprivileged.
INSERT INTO public.users (id, display_name, email, password, role)
SELECT '55555555-5555-4555-8555-555555555555', 'Signup Administrator',
       'e2e-signup-admin@example.invalid', password, 'admin'
FROM public.users WHERE email = 'e2e-login@moriahproject.org'
ON CONFLICT DO NOTHING;

INSERT INTO public.signup_allowlist (email) VALUES
    ('e2e-signup-chromium@moriahproject.org'),
    ('e2e-signup-firefox@moriahproject.org'),
    ('e2e-signup-webkit@moriahproject.org')
ON CONFLICT DO NOTHING;
