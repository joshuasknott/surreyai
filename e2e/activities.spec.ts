import { expect, test } from '@playwright/test';

test('All activities on a detail page opens the full activities listing', async ({ page }) => {
  await page.goto('/activities/unavailable');
  await expect(page.getByRole('heading', { name: 'This activity isn’t available.' })).toBeVisible();

  await page.getByRole('link', { name: 'All activities', exact: true }).click();

  await expect(page).toHaveURL('/activities');
  await expect(page.getByRole('heading', { name: 'What’s happening.' })).toBeVisible();
});
