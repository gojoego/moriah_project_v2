import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'node:path';

dotenv.config({
    path: path.resolve(__dirname, '.env.e2e'),
});

export default defineConfig({
    testDir: './tests',
    fullyParallel: false,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 1 : undefined,
    reporter: 'html',

    use: {
        baseURL: 'http://localhost:3000',
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
        video: 'retain-on-failure',
    },

    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] },
        },
        {
            name: 'firefox',
            use: { ...devices['Desktop Firefox'] },
        },
        {
            name: 'webkit',
            use: { ...devices['Desktop Safari'] },
        },
    ],

    webServer: [
        {
            command: 'node tests/fixtures/signup-mail.mjs',
            url: 'http://127.0.0.1:45991/health',
            reuseExistingServer: false,
        },
        {
            command: 'npm --prefix ../backend run dev:e2e',
            url: 'http://localhost:4000/health',
            env: {
                RESEND_BASE_URL: 'http://127.0.0.1:45991',
                RESEND_API_KEY: 'synthetic-only',
                RESEND_FROM_EMAIL: 'e2e@example.invalid',
                BETA_ALLOWED_EMAILS: [
                    'e2e-signup-chromium@moriahproject.org',
                    'e2e-signup-firefox@moriahproject.org',
                    'e2e-signup-webkit@moriahproject.org',
                ].join(','),
            },
            reuseExistingServer: false,
        },
        {
            command: 'npm run dev',
            url: 'http://localhost:3000',
            reuseExistingServer: !process.env.CI,
            env: {
                ...process.env,
                NEXT_PUBLIC_API_BASE_URL: 'http://localhost:4000',
            },
        },
    ],
});