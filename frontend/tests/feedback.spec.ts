import { expect, test } from "@playwright/test";

test("footer sends visitors to sign in for feedback", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("contentinfo").getByRole("link", { name: "Feedback" }).click();
    await expect(page).toHaveURL("/auth/login");
});

test("profile feedback validates, preserves a failed draft and submits once", async ({ page }) => {
    await page.goto("/auth/login");
    await page.getByPlaceholder("Email").fill(process.env.PLAYWRIGHT_TEST_EMAIL!);
    await page.getByPlaceholder("Password").fill(process.env.PLAYWRIGHT_TEST_EMAIL_PASSWORD!);
    await page.getByRole("button", { name: "Log in" }).click();
    await page.getByRole("link", { name: "Share your feedback" }).click();
    await page.setViewportSize({ width: 375, height: 812 });
    const message = page.getByLabel("Feedback message");
    const submit = page.getByRole("button", { name: "Submit feedback" });
    const consent = page.getByRole("checkbox", { name: /contact me/i });
    await expect(consent).not.toBeChecked();
    await page.getByLabel("Category").selectOption("accessibility");
    await message.fill(" short ");
    await submit.click();
    await expect(page.locator("form").getByRole("alert")).toContainText("10");
    const draft = "Synthetic keyboard feedback";
    await message.fill(draft);
    await page.getByLabel("Contact email").fill("test@example.org");
    await submit.click();
    await expect(page.locator("form").getByRole("alert")).toContainText("consent");
    await consent.check();

    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    let submissions = 0;
    await page.route("**/api/feedback", async route => {
        if (route.request().method() !== "POST") return route.continue();
        if (++submissions > 1) return route.continue();
        await pending;
        await route.fulfill({ status: 500, headers: { "Access-Control-Allow-Origin": "*" }, json: {} });
    });
    await submit.click();
    await expect(page.getByRole("button", { name: "Submitting…" })).toBeDisabled();
    release();
    await expect(page.locator("form").getByRole("alert")).toContainText("try again");
    await expect(message).toHaveValue(draft);
    await expect(consent).toBeChecked();
    await submit.click();
    await expect(page.getByText("Thank you for sharing your feedback.")).toBeVisible();
    expect(submissions).toBe(2);
    await expect(message).toHaveValue("");
    await expect(consent).not.toBeChecked();

    await message.fill(draft);
    await page.getByLabel("Category").selectOption("general");
    await page.evaluate(() => localStorage.setItem("moriah-token", "changed-session"));
    await submit.click();
    await expect(page.locator("form").getByRole("alert")).toContainText("session");
    expect(submissions).toBe(2);
});
