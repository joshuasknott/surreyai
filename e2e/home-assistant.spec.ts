import { expect, test } from '@playwright/test';

test.describe('Homepage Ask AI', () => {
  test.use({ hasTouch: true });

  for (const [width, height] of [[360, 800], [390, 844], [430, 932]]) {
    test(`links remain reachable at the bottom edge at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);

      for (const [selector, target] of [
        ['#committee .flow-committee__profile', 2],
        ['#contact .community-socials a', 1],
        ['footer nav a', 4],
      ] as const) {
        const links = page.locator(selector);
        // Put each link in the former launcher's tap zone without letting
        // Playwright scroll it back to the middle before the hit test.
        const blocked = await links.evaluateAll(anchors => anchors.flatMap((anchor, index) => {
          const box = anchor.getBoundingClientRect();
          window.scrollBy({ top: box.top + box.height / 2 - (innerHeight - 40), behavior: 'instant' });
          const { x, y, width, height } = anchor.getBoundingClientRect();
          return anchor.contains(document.elementFromPoint(x + width / 2, y + height / 2)) ? [] : [index];
        }));
        expect.soft(blocked, selector).toEqual([]);

        // Tab to a right-hand link with room for its focus outline.
        const link = links.nth(target);
        await links.nth(target - 1).focus();
        await link.evaluate(anchor => {
          window.scrollBy({ top: anchor.getBoundingClientRect().bottom - innerHeight + 8, behavior: 'instant' });
        });
        await page.keyboard.press('Tab');
        await expect(link).toBeFocused();
        await expect(link).toBeInViewport({ ratio: 1 });
        await link.tap({ trial: true });
      }

      const toggle = page.locator('.assistant-toggle');
      await toggle.scrollIntoViewIfNeeded();
      const widget = page.locator('[data-assistant-widget]');
      const before = await widget.boundingBox();
      await toggle.tap();
      await expect(page.locator('.assistant-input')).toBeFocused();
      await page.locator('.assistant-close').tap();
      await expect(toggle).toBeFocused();
      expect(await widget.boundingBox()).toEqual(before);
    });
  }
});

test('desktop Ask AI stays in the bottom right while scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.evaluate(() => document.fonts.ready);
  const toggle = page.locator('.assistant-toggle');
  const before = (await toggle.boundingBox())!;
  expect(before.x + before.width).toBe(1440 - 18);
  expect(before.y + before.height).toBe(900 - 16);
  await page.locator('#committee').scrollIntoViewIfNeeded();
  expect(await toggle.boundingBox()).toEqual(before);
});
