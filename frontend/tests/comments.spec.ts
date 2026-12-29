import { expect, test as base, type APIRequestContext, type Page } from "@playwright/test";

const api = "http://localhost:4000/api";
type Story = { url: string; token: string };

async function withStory(request: APIRequestContext, memberToken: string, provide: (story: Story) => Promise<void>) {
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
}

const test = base.extend<{ writableStory: Story }, { memberToken: string; story: Story }>({
    memberToken: [async ({ playwright }, provide) => {
        const request = await playwright.request.newContext();
        const login = await request.post(api + "/auth/login", { data: {
            email: "e2e-comments@moriahproject.org",
            password: process.env.PLAYWRIGHT_TEST_EMAIL_PASSWORD,
        } });
        expect(login.status()).toBe(200);
        const { token } = await login.json();
        await request.dispose();
        await provide(token);
    }, { scope: "worker" }],
    // Only tests that mock thread reads and writes share a read-only parent.
    story: [async ({ playwright, memberToken }, provide) => {
        const request = await playwright.request.newContext();
        try {
            await withStory(request, memberToken, provide);
        } finally {
            await request.dispose();
        }
    }, { scope: "worker" }],
    writableStory: async ({ request, memberToken }, provide) => {
        await withStory(request, memberToken, provide);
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

test("member validates, retries a draft, then cancels, retries and confirms deletion", async ({ page, writableStory: story }) => {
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
    const batches: string[][] = [];
    await page.route("**/api/comments/me/ownership", route => {
        const { ids } = route.request().postDataJSON();
        batches.push(ids);
        expect(ids.length).toBeLessThanOrEqual(50);
        return route.fulfill({ json: ids.includes(rows[0].id) ? [rows[0].id] : [] });
    });
    await page.goto(story.url);
    const thread = page.getByRole("region", { name: "Comments" });
    const articles = thread.getByRole("article");
    await expect(articles.first().getByRole("button", { name: "Delete" })).toBeVisible();
    for (const count of [40, 60, 61]) {
        await thread.getByRole("button", { name: "Load more" }).click();
        await expect(articles).toHaveCount(count);
        await expect.poll(() => batches.flat()).toEqual(rows.slice(0, count).map(row => row.id));
    }
    await expect(thread.getByRole("button", { name: "Delete" })).toHaveCount(1);
    await expect(articles.first().getByRole("button", { name: "Delete" })).toBeVisible();
    expect(batches.map(batch => batch.length)).toEqual([20, 20, 20, 1]);
    const before = batches.length;
    await page.route("**/api/admin/comments/*/status", async route => {
        expect(route.request().method()).toBe("PATCH");
        expect(route.request().postDataJSON()).toEqual({ status: "hidden" });
        expect(route.request().headers().authorization).toBe("Bearer " + story.token);
        await route.fulfill({ status: 204 });
    });
    await articles.nth(1).getByRole("button", { name: "Hide" }).click();
    await expect(articles).toHaveCount(60);
    await expect.poll(() => batches.slice(before).flat()).toEqual(rows.filter((_, i) => i !== 1).map(row => row.id));
    expect(batches.slice(before).map(batch => batch.length)).toEqual([50, 10]);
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

for (const source of ["ownership", "post"]) {
    test(`${source} 401 revalidates the session and invites sign-in`, async ({ page, story }) => {
        await signedIn(page, story.token);
        await mockPages(page, source === "ownership" ? 1 : 0);
        let rejected = false;
        await page.route("**/api/users/me", route => rejected
            ? route.fulfill({ status: 401, json: {} })
            : route.continue());
        const url = source === "ownership" ? "**/api/comments/me/ownership" : "**/api/posts/*/comments";
        await page.route(url, route => {
            rejected = true;
            return route.fulfill({ status: 401, json: {} });
        });
        await page.goto(story.url);
        const thread = page.getByRole("region", { name: "Comments" });
        if (source === "post") {
            await thread.getByRole("textbox").fill("A memory");
            await thread.getByRole("button", { name: "Post comment" }).click();
        }
        await expect(thread.getByRole("link", { name: /sign in/i })).toBeVisible();
        await expect(thread.getByRole("textbox")).toHaveCount(0);
    });
}

test("a late 401 does not revalidate a replacement bearer", async ({ page, story }) => {
    await signedIn(page, story.token);
    await mockPages(page, 0);
    await page.goto(story.url);
    const thread = page.getByRole("region", { name: "Comments" });
    await thread.getByRole("textbox").fill("A memory");
    let refreshes = 0;
    await page.route("**/api/users/me", route => {
        refreshes++;
        return route.fulfill({ status: 401, json: {} });
    });
    await page.route("**/api/posts/*/comments", async route => {
        await page.evaluate(() => localStorage.setItem("moriah-token", "replacement"));
        await route.fulfill({ status: 401, json: {} });
    });
    await thread.getByRole("button", { name: "Post comment" }).click();
    await expect(thread.getByRole("link", { name: /sign in/i })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("moriah-token"))).toBe("replacement");
    expect(refreshes).toBe(0);
});

async function mockStories(page: Page, ids: string[]) {
    await page.route("**/api/posts?*", route => {
        const before = new URL(route.request().url()).searchParams.get("before");
        const start = ids.findIndex(id => id === before) + 1;
        return route.fulfill({ json: ids.slice(start, start + 20).map((id, i) => ({
            id, deceased_name: "Story " + (start + i + 1), author_name: "A writer", content: "A shared memory",
            status: "published", cursor_created_at: rows[start + i].created_at,
        })) });
    });
}

test("inline previews batch stories and expand only the selected thread for a visitor", async ({ page }) => {
    const ids = [crypto.randomUUID(), crypto.randomUUID()];
    await mockStories(page, ids);
    const batches: string[][] = [];
    await page.route("**/api/comments/previews", route => {
        batches.push(route.request().postDataJSON().postIds);
        return route.fulfill({ json: {
            [ids[0]]: { comments: rows.slice(0, 2), hasMore: true },
            [ids[1]]: { comments: [rows[3]], hasMore: false },
        } });
    });
    const reads: string[] = [];
    await page.route("**/api/posts/*/comments?*", route => {
        const url = new URL(route.request().url());
        reads.push(url.pathname);
        expect(url.searchParams.get("after")).toBe(rows[1].id);
        expect(url.searchParams.get("afterCreatedAt")).toBe(rows[1].created_at);
        return route.fulfill({ json: [rows[2]] });
    });
    await page.goto("/posts");
    const thread = page.getByRole("region", { name: "Comments on Story 1" });
    await expect(thread.getByRole("article")).toHaveCount(2);
    await expect(page.getByText("Memory 4")).toBeVisible();
    expect(batches).toEqual([ids]);
    expect(reads).toEqual([]);
    await expect(thread.getByRole("link", { name: /Add a comment/ })).toHaveAttribute("href", "/auth/login");
    await expect(thread.getByRole("textbox")).toHaveCount(0);
    await thread.getByRole("button", { name: "View more comments" }).click();
    await expect(thread.getByText("Memory 3")).toBeVisible();
    expect(reads).toEqual([`/api/posts/${ids[0]}/comments`]);
    await expect(page.getByRole("link", { name: "Read story about Story 1" })).toHaveAttribute("href", "/posts/" + ids[0]);
    await expect(page).toHaveURL("/posts");
});

test("inline member posts and deletes a comment without leaving Stories", async ({ page, writableStory: story }) => {
    await signedIn(page, story.token);
    await mockStories(page, [story.url.slice("/posts/".length)]);
    await page.goto("/posts");
    const thread = page.getByRole("region", { name: "Comments on Story 1" });
    await thread.getByRole("button", { name: "Add a comment" }).click();
    const field = thread.getByRole("textbox", { name: "Your comment" });
    await expect(field).toBeFocused();
    await field.fill("A kind memory");
    await thread.getByRole("button", { name: "Post comment" }).click();
    await expect(thread.getByText("A kind memory")).toBeVisible();
    await page.reload();
    await thread.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(thread.getByText("Comment deleted.")).toBeFocused();
    await expect(thread.getByRole("article")).toHaveCount(0);
    await expect(page).toHaveURL("/posts");
});

test("inline ownership batches a full page, preserves drafts on pagination and resets on logout", async ({ page, memberToken }) => {
    await signedIn(page, memberToken);
    await page.setViewportSize({ width: 375, height: 812 });
    const ids = Array.from({ length: 21 }, () => crypto.randomUUID());
    await mockStories(page, ids);
    const previews: string[][] = [];
    const lookups: string[][] = [];
    await page.route("**/api/comments/previews", route => {
        const postIds: string[] = route.request().postDataJSON().postIds;
        previews.push(postIds);
        return route.fulfill({ json: Object.fromEntries(postIds.map(id => {
            const start = ids.indexOf(id) * 2;
            return [id, { comments: rows.slice(start, start + 2), hasMore: false }];
        })) });
    });
    await page.route("**/api/comments/me/ownership", route => {
        const batch: string[] = route.request().postDataJSON().ids;
        lookups.push(batch);
        return route.fulfill({ json: batch.filter(id => id === rows[0].id) });
    });
    await page.goto("/posts");
    const first = page.getByRole("region", { name: "Comments on Story 1", exact: true });
    await expect(first.getByRole("button", { name: "Delete" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Delete", exact: true })).toHaveCount(1);
    await first.getByRole("button", { name: "Add a comment" }).press("Enter");
    const draft = first.getByRole("textbox", { name: "Your comment" });
    await draft.fill("A draft for the first story");
    const second = page.getByRole("region", { name: "Comments on Story 2", exact: true });
    await second.getByRole("button", { name: "Add a comment" }).click();
    await second.getByText("Your comment").click();
    await expect(second.getByRole("textbox")).toBeFocused();
    await page.getByRole("button", { name: "Load more stories" }).click();
    await expect(page.getByText("Memory 42")).toBeVisible();
    expect(previews).toEqual([ids.slice(0, 20), ids.slice(20)]);
    expect(lookups).toEqual([rows.slice(0, 40), rows.slice(40, 42)].map(batch => batch.map(row => row.id)));
    await expect(draft).toHaveValue("A draft for the first story");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await page.evaluate(() => {
        localStorage.removeItem("moriah-token");
        window.dispatchEvent(new Event("focus"));
    });
    await expect(first.getByRole("link", { name: /sign in/i })).toBeVisible();
    await expect(first.getByRole("button", { name: "Delete" })).toHaveCount(0);
    await expect(first.getByRole("textbox")).toHaveCount(0);
});

test("inline preview failure leaves story navigation available and can be retried", async ({ page }) => {
    await mockStories(page, [crypto.randomUUID()]);
    await page.route("**/api/comments/previews", route => route.fulfill({ json: {} }));
    await page.route("**/api/comments/previews", route => route.fulfill({ status: 503, json: {} }), { times: 1 });
    await page.goto("/posts");
    const thread = page.getByRole("region", { name: "Comments on Story 1" });
    await expect(thread.getByRole("alert")).toContainText("couldn’t load comments");
    await expect(page.getByRole("link", { name: "Read story about Story 1" })).toBeVisible();
    await thread.getByRole("button", { name: "Try again" }).click();
    await expect(thread.getByText("0 comments")).toBeVisible();
});
