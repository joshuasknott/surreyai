import { expect, test } from '@playwright/test';

for (const [scenario, message] of [
  ['network', 'Check your connection'],
  ['limited', 'Please wait a minute'],
  ['pending', 'Your interest is saved'],
  ['invalid response', 'Please try again'],
] as const) {
  test(`Hack waitlist recovers from ${scenario} without losing consent`, async ({ page }) => {
    // Serve only local fixtures. No request can reach the waitlist service.
    let attempts = 0;
    await page.route('**/*', route => {
      switch (new URL(route.request().url()).pathname) {
        case '/': return route.fulfill({ path: 'apps/hack/index.html' });
        case '/script.js': return route.fulfill({ path: 'apps/hack/script.js' });
        case '/styles.css': return route.fulfill({ path: 'apps/hack/styles.css' });
        case '/api/waitlist':
          if (++attempts > 1) return route.fulfill({ json: { ok: true } });
          if (scenario === 'network') return route.abort();
          if (scenario === 'limited') return route.fulfill({ status: 429, json: {} });
          if (scenario === 'pending') return route.fulfill({
            status: 503, json: { saved: true, notificationPending: true },
          });
          return route.fulfill({ body: 'invalid' });
        default: return route.abort();
      }
    });
    await page.goto('http://127.0.0.1/');
    const email = page.locator('#email');
    const consent = page.locator('#consent');
    const submit = page.locator('#signup-submit');
    await email.fill('test@example.invalid');
    await consent.check();
    await submit.click();
    await expect(page.getByRole('alert')).toContainText(message);
    await expect(submit).toBeFocused();
    await expect(page.locator('#interest-form')).toHaveAttribute('aria-busy', 'false');
    await expect(email).toBeEditable();
    await expect(email).toHaveValue('test@example.invalid');
    await expect(consent).toBeChecked();
    await expect(consent).toBeEnabled();
    await page.keyboard.press('Enter');
    await expect(page.locator('#email-status')).toBeFocused();
    await expect(page.getByRole('alert')).toBeHidden();
    expect(attempts).toBe(2);
  });
}
