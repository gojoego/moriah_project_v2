import { expect, test } from "@playwright/test";

for (const sessionChanged of [false, true]) {
    test(sessionChanged ? "requires a reload when the displayed profile session changes" :
        "requires a remembrance choice and clears the deleted account session", async ({ page }) => {
        const token = "synthetic-account-deletion-bearer";
        await page.addInitScript(value => {
            if (window.location.pathname === "/user_profile") localStorage.setItem("moriah-token", value);
        }, token);

        const headers = {
            "access-control-allow-origin": "*",
            "access-control-allow-methods": "GET, DELETE",
            "access-control-allow-headers": "authorization, content-type",
        };
        let deletionRequests = 0;
        await page.route("**/api/users/me", async route => {
            if (route.request().method() === "OPTIONS") {
                await route.fulfill({ status: 204, headers });
                return;
            }
            if (route.request().method() === "DELETE") {
                deletionRequests++;
                expect(route.request().postDataJSON()).toEqual({
                    password: "synthetic-password",
                    remembrances: "preserve",
                });
                expect(route.request().headers().authorization).toBe(`Bearer ${token}`);
                await route.fulfill({ status: 204, headers });
                return;
            }

            await route.fulfill({ headers, json: {
                id: "synthetic-id", displayName: "Synthetic owner", email: "synthetic@example.invalid", role: "user",
            } });
        });
        await page.route("**/api/posts/me", route => route.fulfill({ headers, json: [] }));

        await page.goto("/user_profile");
        await page.getByText("Delete account", { exact: true }).click();
        await page.getByLabel("Confirm your password").fill("synthetic-password");
        const submit = page.getByRole("button", { name: "Permanently delete account" });
        await expect(submit).toBeDisabled();
        await page.getByLabel("Keep published remembrances without my account name").check();
        if (sessionChanged) {
            await page.evaluate(() => localStorage.setItem("moriah-token", "other-session"));
        }
        await submit.click();

        if (sessionChanged) {
            await expect(page.getByRole("alert").filter({ hasText: "Your session changed" })).toHaveText("Your session changed. Reload the profile before deleting an account.");
            await expect(submit).toBeDisabled();
            expect(deletionRequests).toBe(0);
            return;
        }

        await expect(page).toHaveURL("/auth/login");
        expect(await page.evaluate(() => localStorage.getItem("moriah-token"))).toBeNull();
    });
}
