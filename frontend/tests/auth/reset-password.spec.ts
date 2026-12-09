import { expect, test } from "@playwright/test";

test("keeps a reset credential out of the active URL and referrers", async ({ page }) => {
    const code = "a".repeat(64);
    const reset = await page.goto(`/auth/reset-password#token=${code}`);
    expect(reset?.headers()["referrer-policy"]).toBe("no-referrer");
    expect(reset?.headers()["cache-control"]).toBe("no-store");
    await expect(page).toHaveURL("/auth/reset-password");
    await expect(page.getByRole("button", { name: "Reset password" })).toBeEnabled();

    const link = page.getByRole("link", { name: "About", exact: true }).first();
    const navigation = page.waitForRequest(request => request.isNavigationRequest() &&
        new URL(request.url()).pathname === "/about");
    // A full navigation checks the document header, bypassing client-side routing.
    await link.evaluate(element => window.location.assign((element as HTMLAnchorElement).href));
    expect((await navigation).headers().referer).toBeUndefined();
});
