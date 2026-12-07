import {
    test,
    expect
} from '@playwright/test';

test.describe('Logout', () => {

    test('user can log out successfully', async ({ page }) => {

        await page.goto('/auth/login');

        await page.getByPlaceholder('Email').fill(
            process.env.PLAYWRIGHT_TEST_EMAIL!
        );

        await page.getByPlaceholder('Password').fill(
            process.env.PLAYWRIGHT_TEST_EMAIL_PASSWORD!
        );

        await page.getByRole('button', {
            name: 'Log in',
        }).click();

        await expect(page)
            .toHaveURL('/user_profile');

        const token = await page.evaluate(() => localStorage.getItem('moriah-token'));
        expect(token).toBeTruthy();

        const revoked = page.waitForResponse(response =>
            new URL(response.url()).pathname === '/api/auth/logout' &&
            response.request().method() === 'POST'
        );
        await page.getByRole('button', { name: 'Log Out' }).click();
        const logoutResponse = await revoked;
        expect(logoutResponse.status()).toBe(204);

        await expect(page).toHaveURL('/auth/login');
        expect(await page.evaluate(() => localStorage.getItem('moriah-token'))).toBeNull();

        const profile = await page.request.get(new URL('/api/users/me', logoutResponse.url()).href, {
            headers: { Authorization: `Bearer ${token}` },
        });
        expect(profile.status()).toBe(401);
    });
});
