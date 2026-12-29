import { expect, test } from "@playwright/test";

test("admin can retry loading signup access and confirm or cancel a mode change on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    await page.addInitScript(() => localStorage.setItem("moriah-token", "synthetic-admin"));
    await page.route("**/api/users/me", route => route.fulfill({ json: {
        id: "fixture", displayName: "Test admin", role: "admin", email: "admin@example.invalid",
    } }));
    let mode = "invite_only";
    let unavailable = true;
    const updates: string[] = [];
    await page.route("**/api/admin/signup-access*", route => {
        const request = route.request();
        expect(request.headers().authorization).toBe("Bearer synthetic-admin");
        if (unavailable) return route.fulfill({ status: 503, json: {} });
        if (request.method() === "PATCH") {
            mode = request.postDataJSON().mode;
            updates.push(mode);
            return route.fulfill({ status: 204 });
        }
        return route.fulfill({ json: { mode, emails: [], hasMore: false } });
    });
    await page.goto("/admin/signup-access");
    await expect(page.getByText(/Couldn’t load signup access/)).toBeVisible();
    unavailable = false;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText("No approved emails yet.")).toBeVisible();
    const save = page.getByRole("button", { name: "Save mode" });
    await expect(save).toBeDisabled();
    await page.getByRole("radio", { name: /^Open/ }).check();
    await save.press("Enter");
    const dialog = page.getByRole("alertdialog");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    expect(updates).toEqual([]);
    for (const label of ["Open", "Closed", "Invite only"]) {
        await page.getByRole("radio", { name: new RegExp("^" + label) }).check();
        await save.click();
        await expect(dialog).toContainText(label);
        await dialog.getByRole("button", { name: "Confirm change" }).click();
        await expect(page.getByText("Current setting " + label)).toBeVisible();
        await expect(page.getByText("Registration mode updated.")).toBeVisible();
    }
    expect(updates).toEqual(["open", "closed", "invite_only"]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.evaluate(() => {
        localStorage.removeItem("moriah-token");
        window.dispatchEvent(new Event("focus"));
    });
    await expect(page.getByText(/Please sign in again/)).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
});

test("an administrator adds, reloads and removes an approval without exposing the list to members", async ({ page, browserName }) => {
    await page.goto("/auth/login");
    await page.getByPlaceholder("Email").fill("e2e-signup-admin@example.invalid");
    await page.getByPlaceholder("Password").fill(process.env.PLAYWRIGHT_TEST_EMAIL_PASSWORD!);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL("/user_profile");
    await page.goto("/admin");
    await page.getByRole("link", { name: "Signup Access" }).click();
    const email = `approval-${browserName}@example.invalid`;
    const input = page.getByRole("textbox", { name: "Email address", exact: true });
    await input.fill(email.toUpperCase());
    const add = page.getByRole("button", { name: "Approve email" });
    await add.click();
    await expect(page.getByText("Email approved.")).toBeVisible();
    await page.reload();
    const entry = page.getByText(email, { exact: true });
    await expect(entry).toBeVisible();
    await input.fill(email);
    await add.click();
    await expect(page.getByText("That email is already approved.")).toBeVisible();
    await page.getByRole("button", { name: "Remove " + email }).click();
    await expect(page.getByText("Approval removed.")).toBeVisible();
    await expect(entry).toHaveCount(0);
    await page.evaluate(() => localStorage.removeItem("moriah-token"));
    await page.goto("/auth/login");
    await page.getByPlaceholder("Email").fill(process.env.PLAYWRIGHT_TEST_EMAIL!);
    await page.getByPlaceholder("Password").fill(process.env.PLAYWRIGHT_TEST_EMAIL_PASSWORD!);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL("/user_profile");
    await page.goto("/admin/signup-access");
    await expect(page).toHaveURL("/");
    await expect(page.getByText("Approved emails")).toHaveCount(0);
});
