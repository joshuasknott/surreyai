import { expect, test } from '@playwright/test';

const event = {
  id: 'intro-to-ai',
  kind: 'event',
  category: 'Workshop',
  title: 'Introduction to AI',
  description: 'A hands-on workshop open to every degree.',
  date: '2035-10-24',
  startTime: '18:00',
  endTime: '20:00',
  location: 'Stag Hill',
  registrationUrl: '',
};

test('programme polls keep focus on unchanged links and show arrows through unpublishing', async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    const fetchOriginal = window.fetch.bind(window);
    let refreshes = 0;
    window.fetch = async (input, init) => {
      const response = await fetchOriginal(input, init);
      if (input === '/api/programme') {
        const readJson = response.json.bind(response);
        response.json = async () => {
          const data = await readJson();
          // Observe completion after the application has processed the JSON.
          setTimeout(() => { document.documentElement.dataset.programmeRefreshes = String(++refreshes); }, 0);
          return data;
        };
      }
      return response;
    };
  });

  let activities: typeof event[] = [];
  await page.route('**/api/programme', route => route.fulfill({ json: activities }));
  await page.goto('/#programme');
  const programme = page.locator('[data-programme-events]');
  const refreshCount = page.locator('html');
  await expect(refreshCount).toHaveAttribute('data-programme-refreshes', '1');

  activities = [event];
  await page.clock.fastForward(30_000);
  const eventLink = programme.getByRole('link', { name: 'View event' });
  await expect(eventLink).toBeVisible();
  await expect(refreshCount).toHaveAttribute('data-programme-refreshes', '2');
  await eventLink.focus();
  await expect(eventLink).toBeFocused();
  await page.clock.fastForward(30_000);
  await expect(refreshCount).toHaveAttribute('data-programme-refreshes', '3');

  expect.soft(await eventLink.evaluate(link => link === document.activeElement), 'focus survives the unchanged poll').toBe(true);
  await expect.soft(eventLink.locator('svg[aria-hidden="true"]'), 'the refreshed event link has its arrow').toBeVisible();

  activities = [{ ...event, title: 'Updated AI workshop' }];
  await page.clock.fastForward(30_000);
  await expect(programme.getByRole('heading', { name: 'Updated AI workshop' })).toBeVisible();

  activities = [];
  await page.clock.fastForward(30_000);
  await expect(eventLink).toHaveCount(0);
  const emptyLink = programme.getByRole('link', { name: 'Join the WhatsApp' });
  await expect(emptyLink).toBeVisible();
  await expect.soft(emptyLink.locator('svg[aria-hidden="true"]'), 'the empty state link keeps its arrow').toBeVisible();
});
