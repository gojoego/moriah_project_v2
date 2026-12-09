
import { expect, test } from "@playwright/test";

for (const scenario of ["unchanged", "changed-before", "changed-during"] as const) {
    test(
        scenario === "changed-before"
            ? "requires a reload when the displayed profile session changes"
            : scenario === "changed-during"
                ? "preserves the newer session when account deletion succeeds"
                : "requires a remembrance choice and clears the deleted account session",
        async ({ page }) => {
            const token = "synthetic-account-deletion-bearer";
            const newerToken = "other-session";

            await page.addInitScript(value => {
                if (
                    window.location.pathname === "/user_profile" &&
                    !sessionStorage.getItem("deletion-test-initialized")
                ) {
                    localStorage.setItem("moriah-token", value);
                    sessionStorage.setItem("deletion-test-initialized", "true");
                }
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

                    expect(route.request().headers().authorization)
                        .toBe(`Bearer ${token}`);

                    if (scenario === "changed-during") {
                        await page.evaluate(value => {
                            localStorage.setItem("moriah-token", value);
                        }, newerToken);
                    }

                    await route.fulfill({ status: 204, headers });
                    return;
                }

                await route.fulfill({
                    headers,
                    json: {
                        id: "synthetic-id",
                        displayName: "Synthetic owner",
                        email: "synthetic@example.invalid",
                        role: "user",
                    },
                });
            });

            await page.route("**/api/posts/me", route =>
                route.fulfill({ headers, json: [] })
            );

            await page.goto("/user_profile");
            await page.getByText("Delete account", { exact: true }).click();
            await page.getByLabel("Confirm your password").fill("synthetic-password");

            const submit = page.getByRole("button", {
                name: "Permanently delete account",
            });

            await expect(submit).toBeDisabled();

            await page.getByLabel(
                "Keep published remembrances without my account name"
            ).check();

            if (scenario === "changed-before") {
                await page.evaluate(value => {
                    localStorage.setItem("moriah-token", value);
                }, newerToken);
            }

            if (scenario === "changed-during") {
                const confirmation = page.waitForEvent("dialog");
                const reload = page.waitForEvent("framenavigated", {
                    predicate: frame => frame === page.mainFrame(),
                });

                const click = submit.click();
                const dialog = await confirmation;

                const message = dialog.message();
                await dialog.accept();

                await click;
                await reload;

                expect(message).toBe("Your account has been successfully deleted.");
                await expect(page).toHaveURL("/user_profile");

                expect(await page.evaluate(() =>
                    localStorage.getItem("moriah-token")
                )).toBe(newerToken);

                expect(deletionRequests).toBe(1);
                return;
            }

            await submit.click();

            if (scenario === "changed-before") {
                await expect(
                    page.getByRole("alert").filter({
                        hasText: "Your session changed",
                    })
                ).toHaveText(
                    "Your session changed. Reload the profile before deleting an account."
                );

                await expect(submit).toBeDisabled();
                expect(deletionRequests).toBe(0);
                return;
            }

            await expect(page).toHaveURL("/auth/login");

            expect(await page.evaluate(() =>
                localStorage.getItem("moriah-token")
            )).toBeNull();

            expect(deletionRequests).toBe(1);
        }
    );
}
