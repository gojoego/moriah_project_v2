import { expect, test } from "@playwright/test";

test("requires a remembrance choice and clears the deleted account session", async ({ page }) => {
    const token = "synthetic-account-deletion-bearer";
    await page.addInitScript(value => {
        if (window.location.pathname === "/user_profile") localStorage.setItem("moriah-token", value);
    }, token);

    const headers = {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, DELETE",
        "access-control-allow-headers": "authorization, content-type",
    };
    await page.route("**/api/users/me", async route => {
        if (route.request().method() === "OPTIONS") {
            await route.fulfill({ status: 204, headers });
            return;
        }
        if (route.request().method() === "DELETE") {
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
    await submit.click();

    await expect(page).toHaveURL("/auth/login");
    expect(await page.evaluate(() => localStorage.getItem("moriah-token"))).toBeNull();
});
