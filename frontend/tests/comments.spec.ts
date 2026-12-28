import { expect, test as base, type Page } from "@playwright/test";

const api = "http://localhost:4000/api";
const test = base.extend<{ story: { url: string; token: string } }, { memberToken: string }>({
    memberToken: [async ({ playwright }, provide) => {
        const request = await playwright.request.newContext();
        const login = await request.post(api + "/auth/login", { data: {
            email: process.env.PLAYWRIGHT_TEST_EMAIL,
            password: process.env.PLAYWRIGHT_TEST_EMAIL_PASSWORD,
        } });
        expect(login.status()).toBe(200);
        const { token } = await login.json();
        await request.dispose();
        await provide(token);
    }, { scope: "worker" }],
    story: async ({ request, memberToken }, provide) => {
        const headers = { Authorization: `Bearer ${memberToken}` };
        const post = await request.post(api + "/posts", { headers, data: {
            deceased_name: "Synthetic remembrance", content: "A shared memory",
        } });
        expect(post.status()).toBe(201);
        const { id } = await post.json();
        try {
            await provide({ url: "/posts/" + id, token: memberToken });
        } finally {
            await request.delete(api + "/posts/" + id, { headers });
        }
    },
});

const rows = Array.from({ length: 61 }, (_, i) => ({
    id: crypto.randomUUID(), author_name: "A reader", content: `Memory ${i + 1}`,
    created_at: `2026-01-01T12:00:00.${String(123400 + i)}Z`,
}));

async function signedIn(page: Page, token: string) {
    await page.addInitScript(value => localStorage.setItem("moriah-token", value), token);
}

async function mockPages(page: Page, count: number) {
    await page.route("**/api/posts/*/comments?*", async route => {
        const params = new URL(route.request().url()).searchParams;
        expect(params.get("limit")).toBe("20");
        const start = rows.findIndex(row => row.id === params.get("after")) + 1;
        if (start) expect(params.get("afterCreatedAt")).toBe(rows[start - 1].created_at);
        await route.fulfill({ json: rows.slice(start, Math.min(count, start + 20)) });
    });
}

test("public comments preserve cursor precision and invite sign-in", async ({ page, story }) => {
    await mockPages(page, 21);
    await page.goto(story.url);
    const thread = page.getByRole("region", { name: "Comments" });
    await expect(thread.getByRole("link", { name: /sign in/i })).toHaveAttribute("href", "/auth/login");
    await expect(thread.getByRole("article")).toHaveCount(20);
    await thread.getByRole("button", { name: "Load more" }).click();
    await expect(thread.getByRole("article")).toHaveCount(21);
    await expect(thread.getByRole("article").last()).toContainText("Memory 21");
    await expect(thread.getByRole("button")).toHaveCount(0);
    await expect(thread.getByRole("textbox")).toHaveCount(0);
});

test("member validates, retries a draft, then cancels, retries and confirms deletion", async ({ page, story }) => {
    await signedIn(page, story.token);
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(story.url);
    const thread = page.getByRole("region", { name: "Comments" });
    const field = thread.getByRole("textbox", { name: "Your comment" });
    const submit = thread.getByRole("button", { name: "Post comment" });
    await expect(thread.getByText("No comments yet.")).toBeVisible();
    await field.fill("   ");
    await submit.click();
    await expect(thread.getByRole("alert")).toContainText("1");
    await field.fill("🌱".repeat(2001));
    await submit.click();
    await expect(thread.getByRole("alert")).toContainText("2,000");
    const draft = "A kind word 🌱\n<em>in plain text</em>";
    await field.fill(draft);
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/posts/*/comments", async route => {
        await waiting;
        await route.fulfill({ status: 500, json: {} });
    }, { times: 1 });
    await submit.click();
    await expect(field).toBeDisabled();
    release();
    await expect(thread.getByRole("alert")).toContainText("try again");
    await expect(field).toHaveValue(draft);
    await submit.click();
    const article = thread.getByRole("article");
    await expect(article).toContainText("<em>in plain text</em>");
    await expect(field).toHaveValue("");
    await expect(article.getByRole("button", { name: "Hide" })).toHaveCount(0);
    const remove = article.getByRole("button", { name: "Delete" });
    await remove.click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("permanent");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(article).toBeVisible();
    await remove.click();
    let releaseDelete!: () => void;
    const deleting = new Promise<void>(resolve => { releaseDelete = resolve; });
    await page.route("**/api/comments/*", async route => {
        await deleting;
        await route.fulfill({ status: 500, json: {} });
    }, { times: 1 });
    await dialog.getByRole("button", { name: "Delete" }).click();
    await expect(dialog.getByRole("button", { name: "Deleting…" })).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
    releaseDelete();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await expect(page.locator("article")).toContainText("<em>in plain text</em>");
    await dialog.getByRole("button", { name: "Delete" }).press("Enter");
    await expect(thread.getByText("No comments yet.")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(thread.getByRole("status")).toBeFocused();
});

test("admin hides without deleting and loses privileges on session change", async ({ page, story }) => {
    await signedIn(page, story.token);
    await page.route("**/api/users/me", route => route.fulfill({ json: {
        id: "fixture", role: "admin", displayName: "A reader", email: "test@example.invalid",
    } }));
    await mockPages(page, 61);
    const batches: number[] = [];
    await page.route("**/api/comments/me/ownership", route => {
        const { ids } = route.request().postDataJSON();
        batches.push(ids.length);
        expect(ids.length).toBeLessThanOrEqual(50);
        return route.fulfill({ json: ids.includes(rows[0].id) ? [rows[0].id] : [] });
    });
    await page.goto(story.url);
    const thread = page.getByRole("region", { name: "Comments" });
    const articles = thread.getByRole("article");
    for (const count of [40, 60, 61]) {
        await thread.getByRole("button", { name: "Load more" }).click();
        await expect(articles).toHaveCount(count);
    }
    await expect(thread.getByRole("button", { name: "Delete" })).toHaveCount(1);
    await expect(articles.first().getByRole("button", { name: "Delete" })).toBeVisible();
    await expect.poll(() => batches.includes(11)).toBe(true);
    const before = batches.length;
    await page.route("**/api/admin/comments/*/status", async route => {
        expect(route.request().method()).toBe("PATCH");
        expect(route.request().postDataJSON()).toEqual({ status: "hidden" });
        expect(route.request().headers().authorization).toBe("Bearer " + story.token);
        await route.fulfill({ status: 204 });
    });
    await articles.nth(1).getByRole("button", { name: "Hide" }).click();
    await expect(articles).toHaveCount(60);
    await expect.poll(() => batches.length).toBeGreaterThan(before);
    await expect(articles.first().getByRole("button", { name: "Delete" })).toBeVisible();
    const other = await page.context().newPage();
    await other.goto("/privacy");
    await other.evaluate(() => localStorage.removeItem("moriah-token"));
    await expect(thread.getByRole("link", { name: /sign in/i })).toBeVisible();
    await expect(thread.getByRole("button", { name: /Hide|Delete/ })).toHaveCount(0);
    await expect(thread.getByRole("textbox")).toHaveCount(0);
});

test("a delayed post cannot update a replacement session", async ({ page, story }) => {
    await signedIn(page, story.token);
    await mockPages(page, 0);
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/posts/*/comments", async route => {
        expect(route.request().headers().authorization).toBe("Bearer " + story.token);
        await waiting;
        await route.fulfill({ status: 201, json: rows[0] });
    });
    await page.goto(story.url);
    const thread = page.getByRole("region", { name: "Comments" });
    await thread.getByRole("textbox").fill("A private draft");
    await thread.getByRole("button", { name: "Post comment" }).click();
    await expect(thread.getByRole("button", { name: "Posting…" })).toBeDisabled();
    const other = await page.context().newPage();
    await other.goto("/privacy");
    await other.evaluate(() => localStorage.setItem("moriah-token", "replacement"));
    await expect(thread.getByRole("textbox")).toHaveCount(0);
    const response = page.waitForResponse(r => r.request().method() === "POST" && r.url().endsWith("/comments"));
    release();
    await response;
    await expect(thread.getByText("No comments yet.")).toBeVisible();
    await expect(thread.getByRole("article")).toHaveCount(0);
    await expect(thread).not.toContainText("Comment posted.");
});

test("a changed stored bearer cannot submit under a cached account", async ({ page, story }) => {
    await signedIn(page, story.token);
    await mockPages(page, 0);
    await page.goto(story.url);
    const thread = page.getByRole("region", { name: "Comments" });
    await expect(thread.getByText("No comments yet.")).toBeVisible();
    await thread.getByRole("textbox").fill("My draft");
    let attempts = 0;
    await page.route("**/api/posts/*/comments", route => {
        attempts++;
        return route.fulfill({ status: 401, json: {} });
    });
    await page.evaluate(() => localStorage.setItem("moriah-token", "a-different-session"));
    await thread.getByRole("button", { name: "Post comment" }).click();
    await expect(thread.getByRole("link", { name: /sign in/i })).toBeVisible();
    expect(attempts).toBe(0);
});
