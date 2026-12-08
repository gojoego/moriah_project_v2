import {
    test,
    expect
} from "@playwright/test";

test.describe("Signup", () => {

    test("user can sign up successfully", async ({
        page,
        browserName,
        request,
    }) => {

        const testId = crypto.randomUUID();
        const testDisplayName = `playwright-${testId}`;
        const testEmail = `e2e-signup-${browserName}@moriahproject.org`;
        const testPassword = "Password123!";

        let releaseScripts!: () => void;
        const scriptsReady = new Promise<void>(resolve => { releaseScripts = resolve; });
        await page.route(url => url.pathname.startsWith("/_next/") && url.pathname.endsWith(".js"), async route => {
            await scriptsReady;
            await route.continue();
        });
        try {
            await page.goto("/auth/signup", { waitUntil: "commit" });
            await expect(page.getByLabel("Email", { exact: true })).toBeDisabled();
            await expect(page.getByLabel("Display name", { exact: true })).toBeDisabled();
        } finally {
            releaseScripts();
        }

        await page.getByLabel("Email").fill(
            testEmail
        );

        await page.getByRole("button", { name: "Email me a verification code" }).click();
        await expect(page.getByRole("status").filter({ hasText: "a verification code will be sent" })).toBeVisible();

        const mailbox = await request.get(`http://127.0.0.1:45991/mail?email=${encodeURIComponent(testEmail)}`);
        expect(mailbox.status()).toBe(200);
        const { code } = await mailbox.json();
        expect(code).toMatch(/^[a-f0-9]{32}$/);
        await page.getByLabel("Verification code", { exact: true }).fill(code);

        await page.getByLabel("Display name").fill(
            testDisplayName
        );

        await page.getByLabel("Password", {
            exact: true
        }).fill(
            testPassword
        );

        await page.getByLabel("Confirm password").fill(
            testPassword
        );

        await page.getByLabel(
            /I agree to the Terms of Service/
        ).check();

        await page.getByLabel(
            /I confirm that I am at least 18 years old/
        ).check();

        await page.getByRole("button", {
            name: "Create Account",
        }).click();

        await expect(page)
            .toHaveURL("/user_profile");

        await expect(page.getByRole("heading", {
            name: `Welcome back, ${testDisplayName}`,
        })).toBeVisible();
    });

});
