import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const publicRoutes = ['/'] as const;
const mojibakePattern = /[âÃÂ\uFFFD]|ðŸ|ï¿½/;
const previewHost = process.env.E2E_HOST || '127.0.0.1';

const sites = [
  {
    key: 'ai',
    name: 'AI',
    origin: `http://${previewHost}:4321`,
    unionUrl: 'https://surreyunion.org/your-activity/clubs-and-societies-a-z/artificial-intelligence-society',
    linktreeUrl: 'https://linktr.ee/surreyaisociety',
    joinUrl: 'https://surreyunion.org/shop/artificial-intelligence-society/9a8a30d9-b5e2-4d40-a864-8e688f5a306a',
    hasThemeToggle: false,
  },
  {
    key: 'business',
    name: 'Business',
    origin: process.env.BUSINESS_E2E_ORIGIN || `http://${previewHost}:4322`,
    unionUrl: 'https://surreyunion.org/your-activity/clubs-and-societies-a-z/business-society',
    linktreeUrl: 'https://linktr.ee/surreybusinesssociety',
    joinUrl: 'https://chat.whatsapp.com/IIk88Q5Y2Du65aC5wmkAPE',
    hasThemeToggle: false,
  },
  {
    key: 'neurotech',
    name: 'Neurotech',
    origin: process.env.E2E_NEUROTECH_ORIGIN || `http://${previewHost}:4323`,
    unionUrl: 'https://surreyunion.org/your-activity/clubs-and-societies-a-z/neurotech-society',
    linktreeUrl: 'https://linktr.ee/surreyneurotechsociety',
    joinUrl: 'https://surreyunion.org/shop/neurotech-society/dff8af2e-9be8-4415-ba54-6e492d3daca8',
    hasThemeToggle: false,
  },
] as const;

function url(origin: string, path: string) {
  return `${origin}${path}`;
}

async function captureRefinementEvidence(page: Page, name: string, fullPage = false) {
  const directory = process.env.REFINEMENT_EVIDENCE_DIR;
  if (!directory) return;
  await mkdir(directory, { recursive: true });
  if (fullPage) {
    for (const image of await page.locator('main img:visible').all()) {
      await image.scrollIntoViewIfNeeded();
      await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  }
  await page.screenshot({ path: join(directory, `${name}.png`), fullPage });
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    html: document.documentElement.scrollWidth - window.innerWidth,
    body: document.body.scrollWidth - window.innerWidth,
  }));

  expect(overflow.html).toBeLessThanOrEqual(1);
  expect(overflow.body).toBeLessThanOrEqual(1);
}

async function expectNoBrokenPublicText(page: Page) {
  const text = await page.locator('body').innerText();
  expect(text).not.toMatch(mojibakePattern);
  expect(text).not.toContain('return Astro.redirect');
}

async function expectNoHashLinks(page: Page) {
  const hashLinks = await page.locator('main a[href="#"], header a[href="#"], footer a[href="#"]').count();
  expect(hashLinks).toBe(0);
}

async function expectAccessibilityBasics(page: Page) {
  const issues = await page.evaluate(() => {
    const isVisible = (element: Element) => {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
    };
    const accessibleName = (element: Element) =>
      element.getAttribute('aria-label') ||
      element.getAttribute('title') ||
      element.textContent?.trim() ||
      element.querySelector('img')?.getAttribute('alt') ||
      '';

    const ids = [...document.querySelectorAll<HTMLElement>('[id]')].map((element) => element.id);
    const duplicateIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
    const unnamedControls = [...document.querySelectorAll('button, a[href]')]
      .filter(isVisible)
      .filter((element) => !accessibleName(element))
      .map((element) => element.outerHTML.slice(0, 120));
    const imagesWithoutAlt = [...document.querySelectorAll('img:not([alt])')]
      .map((element) => element.outerHTML.slice(0, 120));
    const unlabelledFields = [...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input:not([type="hidden"]), textarea, select')]
      .filter(isVisible)
      .filter((element) => {
        const labelledBy = element.getAttribute('aria-labelledby');
        return !element.labels?.length &&
          !element.getAttribute('aria-label') &&
          !element.getAttribute('title') &&
          !(labelledBy && document.getElementById(labelledBy));
      })
      .map((element) => element.outerHTML.slice(0, 120));

    return { duplicateIds, unnamedControls, imagesWithoutAlt, unlabelledFields };
  });

  expect(issues).toEqual({
    duplicateIds: [],
    unnamedControls: [],
    imagesWithoutAlt: [],
    unlabelledFields: [],
  });
}

for (const site of sites.filter(site => site.key === 'ai')) {
  test.describe(`${site.name} public launch checks`, () => {
    test('old society pages permanently redirect to homepage sections', async ({ request }) => {
      for (const [route, anchor] of [['about', 'about'], ['events', 'activities'], ['committee', 'committee'], ['join', 'join']]) {
        const response = await request.get(`${site.origin}/${route}`, { maxRedirects: 0 });
        expect(response.status()).toBe(301);
        expect(response.headers().location).toBe(`/#${site.key === 'ai' && route === 'events' ? 'programme' : anchor}`);
      }
    });

    test('single page has signatories, working section anchors and branded assets', async ({ page, request }) => {
      await page.goto(site.origin, { waitUntil: 'domcontentloaded' });
      for (const role of ['President', 'Vice President', 'Treasurer']) {
        await expect(page.locator('#committee article').filter({ has: page.getByText(role, { exact: true }) }).locator('h3')).not.toBeEmpty();
      }
      const broken = await page.locator('a[href^="/#"], a[href^="#"]').evaluateAll(links => links
        .map(link => (link as HTMLAnchorElement).hash.slice(1))
        .filter(id => !document.getElementById(id)));
      expect(broken).toEqual([]);
      await expect(page.locator('header a[href="/events"], main a[href="/events"], footer a[href="/events"]')).toHaveCount(0);
      await expect(page.locator('.society-header .society-brand img')).toHaveAttribute('src', site.key === 'ai' ? '/logos/optimized/surrey-ai-capsule-44.webp' : '/logos/optimized/society-112.webp');
      for (const path of ['/logos/society.png', '/social-cover.png', '/favicon.png', '/apple-touch-icon.png']) {
        const response = await request.get(`${site.origin}${path}`);
        expect(response.status()).toBe(200);
        expect(response.headers()['content-type']).toContain('image/png');
      }
      const sitemap = await (await request.get(`${site.origin}/sitemap.xml`)).text();
      expect(sitemap.match(/<loc>/g)).toHaveLength(site.key === 'ai' ? 8 : 1);
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await expectNoHorizontalOverflow(page);
        if (site.key === 'business') {
          const notebook = page.locator('.committee-notebook__surface');
          await notebook.scrollIntoViewIfNeeded();
          await expect.poll(() => notebook.evaluate((image: HTMLImageElement) => image.currentSrc.includes('business-committee-notebook-mobile'))).toBe(width <= 700);
          await expect.poll(() => notebook.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
          const overflowingText = await page.locator('#committee h3, #committee p, .editorial-activity h3').evaluateAll(elements => elements.filter(element => element.scrollWidth > element.clientWidth + 1).map(element => element.textContent));
          expect(overflowingText).toEqual([]);
        }
        if (width === 390 || width === 1440) {
          await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
          await captureRefinementEvidence(page, `${site.key}-home-${width}`);
          await page.locator('#committee').scrollIntoViewIfNeeded();
          await captureRefinementEvidence(page, `${site.key}-committee-${width}`);
        }
      }
    });

    test('contact action opens the society email', async ({ page }) => {
      if (site.key === 'business') {
        await page.goto(site.origin);
        const emailLink = page.locator('#contact').getByRole('link', { name: 'ussu.bizsoc@surrey.ac.uk' });
        await expect(emailLink).toBeVisible();
        await expect(emailLink).toHaveAttribute('href', 'mailto:ussu.bizsoc@surrey.ac.uk');
        return;
      }
      await page.addInitScript(() => {
        document.addEventListener('click', event => {
          const link = (event.target as Element).closest('.contact-form__mailto') as HTMLAnchorElement | null;
          if (!link) return;
          (window as typeof window & { openedContactEmail?: string }).openedContactEmail = link.href;
          event.preventDefault();
        }, true);
      });
      await page.goto(site.origin);
      const form = page.locator('[data-contact-form]');
      await form.getByLabel('Your name').fill('Test & Visitor');
      await form.getByLabel('Your email').fill('visitor@example.test');
      await form.getByLabel('Your message').fill('Hello & thanks! Can I join from another course?');
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await form.scrollIntoViewIfNeeded();
        await expectNoHorizontalOverflow(page);
        await captureRefinementEvidence(page, `${site.key}-contact-${width}`);
      }
      await form.getByRole('button', { name: 'Open email app' }).click();
      const href = await page.evaluate(() => (window as typeof window & { openedContactEmail?: string }).openedContactEmail);
      expect(href).toBeTruthy();
      expect(href).toContain(`mailto:${await form.getAttribute('data-email')}?subject=`);
      expect(new URL(href!).searchParams.get('subject')).toBe(`Enquiry for ${await form.getAttribute('data-society')}`);
      expect(new URL(href!).searchParams.get('body')).toContain('Hello & thanks!');
      expect(new URL(href!).searchParams.get('body')).toContain('Test & Visitor');
      expect(new URL(href!).searchParams.get('body')).toContain('visitor@example.test');
      await expect(form.locator('.contact-form__draft, .contact-form__status')).toHaveCount(0);
    });

    for (const route of publicRoutes) {
      test(`${route} renders without mojibake, hash links, or mobile overflow`, async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });

        const response = await page.goto(url(site.origin, route), { waitUntil: 'domcontentloaded' });
        expect(response?.status(), `${site.name} ${route} status`).toBe(200);
        expect(new URL(page.url()).pathname.replace(/\/$/, '') || '/').toBe(route);
        await expect(page.locator('main')).toHaveCount(1);
        await expect(page.locator('main')).toBeVisible();
        await expect(page.locator('main h1')).toHaveCount(1);
        await expect(page.locator('body')).toContainText(/Surrey|Committee|Events|Member|Join|About/i);

        await expectNoBrokenPublicText(page);
        await expectNoHashLinks(page);
        await expectNoHorizontalOverflow(page);
        await expectAccessibilityBasics(page);
        await captureRefinementEvidence(page, `${site.key}-${route.slice(1) || 'home'}-mobile`, true);

        await page.setViewportSize({ width: 1440, height: 1000 });
        await expectNoHorizontalOverflow(page);
        await captureRefinementEvidence(page, `${site.key}-${route.slice(1) || 'home'}-desktop`, true);
      });
    }

    test('publishes social preview metadata and a sitemap', async ({ page, request }) => {
      await page.goto(site.origin, { waitUntil: 'domcontentloaded' });

      const ogImage = page.locator('meta[property="og:image"]');
      await expect(ogImage).toHaveAttribute('content', /^https?:\/\/.+/);
      await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');

      const sitemap = await request.get(url(site.origin, '/sitemap.xml'));
      expect(sitemap.status()).toBe(200);
      expect(await sitemap.text()).toContain('<urlset');
    });

    test('404 renders a not-found state', async ({ page }) => {
      const response = await page.goto(url(site.origin, '/launch-e2e-not-found'), { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(404);
      await expect(page.locator('main')).toContainText(/404|not found|couldn't be found/i);
      await expectNoBrokenPublicText(page);
      await expectNoHashLinks(page);
    });

    test('join dropdown fits the viewport and supports keyboard and outside dismissal', async ({ page }) => {
      await page.goto(site.origin, { waitUntil: 'domcontentloaded' });
      const header = page.locator('.society-header');
      const menu = header.locator('[data-join-menu]');
      const trigger = menu.locator('summary');
      const panel = menu.getByRole('navigation');
      for (const width of [320, 390, 768, 1440]) {
        const height = width === 768 ? 390 : 844;
        await page.setViewportSize({ width, height });
        await expect(panel).toBeHidden();
        await expect(header.locator('a:visible')).toHaveCount(site.key === 'ai' ? 5 : site.key === 'business' && width > 700 ? 4 : 1);
        expect((await trigger.boundingBox())?.height).toBeGreaterThanOrEqual(44);
        await trigger.click();
        await expect(panel).toBeVisible();
        await expect(panel.getByRole('link', { name: 'Join the society' })).toHaveAttribute('href', site.key === 'ai' ? site.joinUrl : site.unionUrl);
        await expect(panel.getByRole('link', { name: 'Linktree' })).toHaveAttribute('href', site.linktreeUrl);
        for (const link of await panel.locator('a').all()) {
          await expect(link.locator('svg').first()).toBeVisible();
          await expect(link).toHaveAccessibleName(/.+/);
          expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
        }
        for (const social of await page.locator(site.key === 'business' ? '.business-contact nav a' : '.community-socials a').all()) {
          await expect(panel.locator(`a[href="${await social.getAttribute('href')}"]`)).toHaveCount(1);
        }
        const bounds = (await panel.boundingBox())!;
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(height);
        await captureRefinementEvidence(page, `${site.key}-join-menu-${width}`);
        await page.keyboard.press('Escape');
        await expect(panel).toBeHidden();
        await expect(trigger).toBeFocused();
        await expectNoHorizontalOverflow(page);
      }
      await trigger.press('Enter');
      await page.keyboard.press('Tab');
      await expect(panel.getByRole('link', { name: 'Join the society' })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
      await trigger.press('Space');
      await expect(panel).toBeVisible();
      await page.keyboard.press('Shift+Tab');
      await expect(panel).toBeHidden();
      await trigger.click();
      await page.locator('main h1').click();
      await expect(panel).toBeHidden();
      await trigger.click();
      await trigger.click();
      await expect(panel).toBeHidden();
    });

    test('hero offers membership and the society discovery action', async ({ page }) => {
      await page.goto(site.origin, { waitUntil: 'domcontentloaded' });
      const links = page.locator('[data-hero-actions] a');
      await expect(links).toHaveCount(2);
      await expect(links.nth(0)).toHaveAccessibleName('Join the society');
      await expect(links.nth(0)).toHaveAttribute('href', site.unionUrl);
      if (site.key === 'business' || site.key === 'ai') {
        await expect(links.nth(1)).toHaveAccessibleName('Explore events');
        await expect(links.nth(1)).toHaveAttribute('href', site.key === 'ai' ? '#programme' : '#activities');
        await links.nth(1).click();
        await expect(page).toHaveURL(`${site.origin}/#${site.key === 'ai' ? 'programme' : 'activities'}`);
        await expect(page.locator(site.key === 'ai' ? '#programme' : '#activities')).toBeInViewport();
      } else {
        await expect(links.nth(1)).toHaveAccessibleName('Linktree');
        await expect(links.nth(1)).toHaveAttribute('href', site.linktreeUrl);
      }
      for (const link of await page.locator('[data-hero-actions] a[href^="https://"]').all()) {
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', /noopener/);
      }
    });

    test('social links have labelled icons and generous click targets', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(site.origin, { waitUntil: 'domcontentloaded' });
      const socialLinks = page.locator(site.key === 'business' ? '.business-contact nav a' : '.community-socials a');
      if (site.key === 'business') await expect(socialLinks).toHaveCount(3);
      for (const link of await socialLinks.all()) {
        await expect(link.locator(site.key === 'business' ? '.business-social-link__icon svg' : 'svg')).toHaveCount(1);
        await expect(link).toHaveAccessibleName(/.+/);
        expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(48);
      }
      if (site.key !== 'business') {
        await expect(page.locator('#committee')).toContainText('Joshua Knott');
        await expect(page.locator('#committee')).not.toContainText('Josh Knott');
      }
    });

    test('keyboard skip link and reduced-motion mode work', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(site.origin, { waitUntil: 'domcontentloaded' });

      await page.keyboard.press('Tab');
      const focusedElement = page.locator(':focus');
      await expect(focusedElement).toHaveAttribute('href', '#main-content');
      await expect(focusedElement).toBeVisible();
      await captureRefinementEvidence(page, `${site.key}-keyboard-reduced-motion`);

      const motion = await page.evaluate(() => {
        const durationMs = (value: string) => Math.max(...value.split(',').map((duration) => {
          const parsed = Number.parseFloat(duration);
          return duration.trim().endsWith('ms') ? parsed : parsed * 1000;
        }));
        return [...document.querySelectorAll<HTMLElement>('main *, header *, footer *')].reduce(
          (maximums, element) => {
            const style = getComputedStyle(element);
            return {
              animation: Math.max(maximums.animation, durationMs(style.animationDuration)),
              transition: Math.max(maximums.transition, durationMs(style.transitionDuration)),
            };
          },
          { animation: 0, transition: 0 },
        );
      });
      expect(motion.animation).toBeLessThanOrEqual(0.1);
      expect(motion.transition).toBeLessThanOrEqual(0.1);
    });

    test('join section links to the correct joining destination', async ({ page }) => {
      await page.goto(url(site.origin, '/join'), { waitUntil: 'domcontentloaded' });

      const membershipLink = page.locator(`#join a[href="${site.joinUrl}"]`).first();
      await expect(membershipLink).toBeVisible();
      await expect(membershipLink).toHaveAttribute('target', '_blank');
      await membershipLink.hover();
      await captureRefinementEvidence(page, `${site.key}-membership-hover`);
      if (site.key === 'business') {
        for (const width of [320, 390]) {
          await page.setViewportSize({ width, height: 844 });
          const copy = (await page.locator('.business-join__copy').boundingBox())!;
          const pencil = (await page.locator('.business-join__pencil').boundingBox())!;
          expect(pencil.y).toBeGreaterThanOrEqual(copy.y + copy.height);
          await expectNoHorizontalOverflow(page);
        }
      }
    });

    test('assistant opens, closes, and is usable on mobile', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(site.origin, { waitUntil: 'domcontentloaded' });

      const toggle = page.locator('[data-assistant-widget] .assistant-toggle');
      await expect(toggle).toBeVisible();
      const siteLogo = await page.locator('.society-header .society-brand img').getAttribute('src');
      const assistantImage = site.key === 'business' ? '/images/business-assistant-fawn.webp' : site.key === 'neurotech' ? '/images/neurotech-assistant-neuron-gold.webp' : '/images/illustrated-speech.webp';
      await expect(toggle.locator('img')).toHaveAttribute('src', assistantImage);
      await expect.poll(() => toggle.locator('img').evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
      await toggle.click();

      const panel = page.locator('[data-assistant-widget] .assistant-panel');
      await expect(panel).toBeVisible();
      await expect(page.locator('[data-assistant-widget] textarea[name="message"]')).toBeVisible();
      await expect(page.locator('[data-assistant-widget] .assistant-send')).toBeVisible();
      await expect(page.locator('[data-assistant-widget] .assistant-starter')).toHaveCount(3);
      await expect(page.locator('[data-assistant-widget] .assistant-starter').first()).toContainText('About');

      const box = await panel.boundingBox();
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390);
      const toggleBox = await toggle.boundingBox();
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(toggleBox?.y ?? 0);

      await page.locator('[data-assistant-widget] .assistant-close').click();
      await expect(panel).toBeHidden();
      await expect(toggle).toBeVisible();
    });

    test('assistant handles loading, service errors, retry and reset without losing close focus', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      let releaseResponse!: () => void;
      const responseGate = new Promise<void>((resolve) => { releaseResponse = resolve; });
      let attempts = 0;
      await page.route('**/api/assistant/chat', async (route) => {
        attempts += 1;
        if (attempts === 1) {
          await responseGate;
          await route.fulfill({ status: 503, json: { message: 'The assistant is unavailable right now. Please try again shortly.' } });
        } else {
          await route.fulfill({ status: 200, json: { message: 'Find confirmed dates on the Events page.' } });
        }
      });
      await page.goto(site.origin, { waitUntil: 'domcontentloaded' });
      const widget = page.locator('[data-assistant-widget]');
      const toggle = widget.locator('.assistant-toggle');
      const panel = widget.locator('.assistant-panel');
      const input = widget.locator('.assistant-input');
      const send = widget.locator('.assistant-send');
      const reset = widget.locator('.assistant-reset');
      const recovery = widget.locator('.assistant-recovery');
      await toggle.click();
      await expect(input).toBeFocused();
      await expect(send).toBeDisabled();
      await input.fill('   ');
      await expect(send).toBeDisabled();
      await input.fill('What events are coming up?');
      await expect(send).toBeEnabled();
      await send.click();
      await expect(widget.locator('.assistant-message.loading')).toBeVisible();
      await expect(widget.locator('.assistant-starters')).toBeVisible();
      await expect(reset).toBeDisabled();
      await expect(input).toBeDisabled();
      await captureRefinementEvidence(page, `${site.key}-assistant-loading`);
      await widget.locator('.assistant-close').click();
      await expect(toggle).toBeFocused();
      releaseResponse();
      await expect(widget.locator('.assistant-message.error')).toHaveText(/unavailable/);
      await expect(panel).toBeHidden();
      await expect(toggle).toBeFocused();
      await toggle.click();
      await expect(recovery).toBeVisible();
      await expect(recovery.getByRole('link', { name: /Activities/ })).toHaveAttribute('href', '/#activities');
      await expect(recovery.getByRole('link', { name: /Join/ })).toHaveAttribute('href', '/#join');
      await captureRefinementEvidence(page, `${site.key}-assistant-error`);
      await input.fill('Where are the confirmed dates?');
      await send.click();
      await expect(widget.locator('.assistant-message.assistant')).toContainText('Events page');
      await expect(recovery).toBeHidden();
      await reset.click();
      await expect(widget.locator('.assistant-message')).toHaveCount(0);
      await expect(widget.locator('.assistant-starters')).toBeVisible();
      await expect(send).toBeDisabled();
      await expect(input).toBeFocused();
      const starter = widget.locator('.assistant-starter').first();
      const suggestedPrompt = await starter.getAttribute('data-prompt');
      await starter.click();
      await expect(widget.locator('.assistant-message.user')).toHaveText(suggestedPrompt || '');
      await expect(widget.locator('.assistant-message.assistant')).toContainText('Events page');
      expect(attempts).toBe(3);
    });

    test('assistant reply keeps focus where the visitor moved it during a send', async ({ page }) => {
      let releaseResponse!: () => void;
      let responseGate = new Promise<void>((resolve) => { releaseResponse = resolve; });
      await page.route('**/api/assistant/chat', async (route) => {
        await responseGate;
        await route.fulfill({ status: 200, json: { message: 'Find confirmed dates on the Events page.' } });
      });
      await page.goto(site.origin, { waitUntil: 'domcontentloaded' });
      const widget = page.locator('[data-assistant-widget]');
      const input = widget.locator('.assistant-input');
      const close = widget.locator('.assistant-close');
      const replies = widget.locator('.assistant-message.assistant');
      await widget.locator('.assistant-toggle').click();

      await input.fill('What events are coming up?');
      await widget.locator('.assistant-send').click();
      await expect(input).toBeDisabled();
      releaseResponse();
      await expect(replies).toHaveCount(1);
      await expect(input).toBeFocused();

      responseGate = new Promise<void>((resolve) => { releaseResponse = resolve; });
      await input.fill('Where are the confirmed dates?');
      await input.press('Enter');
      await expect(input).toBeDisabled();
      await close.focus();
      releaseResponse();
      await expect(replies).toHaveCount(2);
      await expect(close).toBeFocused();
    });

    test('assistant renders verified reply links as safe, clickable anchors', async ({ page }) => {
      await page.route('**/api/assistant/chat', async (route) => {
        await route.fulfill({
          status: 200,
          json: { message: 'Join through [Surrey Students’ Union](https://surreyunion.org/shop/test). See [the committee](/#committee). Follow https://www.instagram.com/surreyaisociety/. [Unsafe](javascript:alert(1))' },
        });
      });
      await page.goto(site.origin, { waitUntil: 'domcontentloaded' });
      const widget = page.locator('[data-assistant-widget]');
      await widget.locator('.assistant-toggle').click();
      await widget.locator('.assistant-input').fill('Where can I find you?');
      await widget.locator('.assistant-send').click();

      const reply = widget.locator('.assistant-message.assistant');
      const membership = reply.getByRole('link', { name: 'Surrey Students’ Union' });
      await expect(membership).toHaveAttribute('href', 'https://surreyunion.org/shop/test');
      await expect(membership).toHaveAttribute('target', '_blank');
      await expect(membership).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(reply.getByRole('link', { name: 'the committee' })).toHaveAttribute('href', '/#committee');
      await expect(reply.getByRole('link', { name: 'Instagram ↗' })).toHaveAttribute('href', 'https://www.instagram.com/surreyaisociety/');
      await expect(reply.getByRole('link', { name: 'Unsafe' })).toHaveCount(0);
    });

    test('admin CMS routes are not available', async ({ page }) => {
      for (const path of ['/admin', '/admin/login', '/admin/invite/accept']) {
        const response = await page.goto(url(site.origin, path), { waitUntil: 'domcontentloaded' });
        expect(response?.status()).toBe(404);
      }
    });

    if (site.key === 'ai') {
      test('static hero keeps readable controls and section navigation at desktop and mobile sizes', async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto(site.origin);
        await page.evaluate(() => document.fonts.ready);
        await expect.poll(() => page.evaluate(() => document.fonts.check('800 20px "Baloo 2"'))).toBe(true);
        const hero = page.locator('.home-hero');
        await expect(hero.getByRole('heading', { level: 1 })).toHaveAccessibleName('Learn it. Build it. Question it.');
        await expect(hero.locator('canvas, video')).toHaveCount(0);
        for (const [width, height] of [[1672, 941], [1440, 900], [1024, 1366], [768, 1024], [390, 844], [320, 740]]) {
          await page.setViewportSize({ width, height });
          const images = hero.locator('img');
          await expect.poll(() => images.evaluateAll((elements) => elements.every((element) => element instanceof HTMLImageElement && element.complete && element.naturalWidth > 0))).toBe(true);
          await expectNoHorizontalOverflow(page);
          await expectAccessibilityBasics(page);
          const heroBox = await hero.boundingBox();
          for (const control of await page.locator('.society-header .ai-home-nav a, .society-header summary, .home-hero__actions a').all()) {
            const box = await control.boundingBox();
            expect(box).toBeTruthy();
            expect(box!.x).toBeGreaterThanOrEqual(0);
            expect(box!.x + box!.width).toBeLessThanOrEqual(width);
            expect(box!.height).toBeGreaterThanOrEqual(44);
            expect(box!.y + box!.height).toBeLessThanOrEqual(heroBox!.y + heroBox!.height);
          }
          const headerBox = await page.locator('.society-header').boundingBox();
          expect(headerBox!.y).toBeGreaterThanOrEqual(0);
          expect(headerBox!.y + headerBox!.height).toBeLessThanOrEqual(heroBox!.y);
          // The first section's decorative wave must not cover the hero actions.
          expect(await page.locator('#about').evaluate(el => getComputedStyle(el, '::before').content)).toBe('none');
          await captureRefinementEvidence(page, `ai-curious-forms-${width}`);
        }
        for (const [name, hash] of [['About', 'about'], ['Events', 'programme'], ['Committee', 'committee']]) {
          await page.goto(site.origin);
          await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name, exact: true }).click();
          await expect(page).toHaveURL(`${site.origin}/#${hash}`);
          await expect(page.locator(`#${hash}`)).toBeInViewport();
        }
      });

      test('mobile homepage uses the portrait artwork without loading a 3D scene', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        const requestedUrls: string[] = [];
        page.on('request', (request) => requestedUrls.push(request.url()));
        await page.goto(site.origin, { waitUntil: 'load' });
        await page.locator('.home-hero').waitFor();
        await expect.poll(() => page.locator('.home-hero__speech').evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);

        expect(requestedUrls.some((requestUrl) => requestUrl.includes('/_image') && requestUrl.includes('illustrated') && requestUrl.includes('speech'))).toBe(true);
        expect(requestedUrls.some((requestUrl) => requestUrl.includes('ai-curious-forms-background'))).toBe(false);
        await expect(page.locator('.home-hero canvas')).toHaveCount(0);
        expect(requestedUrls.some((requestUrl) => requestUrl.includes('w=1800'))).toBe(false);
        expect(requestedUrls.some((requestUrl) => requestUrl.endsWith('.glb'))).toBe(false);
        expect(requestedUrls.some((requestUrl) => requestUrl.includes('HintzeHallExperience'))).toBe(false);
      });
    }

    if (site.key === 'business') {
      test('homepage content is visible without scroll-reveal timing', async ({ page }) => {
        await page.goto(site.origin, { waitUntil: 'domcontentloaded' });
        const hiddenContent = await page.locator('.business-reveal').evaluateAll((elements) =>
          elements.filter((element) => {
            const style = getComputedStyle(element);
            return style.opacity === '0' || style.visibility === 'hidden';
          }).length,
        );
        expect(hiddenContent).toBe(0);
      });
    }

    if (site.hasThemeToggle) {
      test('AI theme toggle works and persists', async ({ page }) => {
        await page.goto(site.origin, { waitUntil: 'domcontentloaded' });

        const initialTheme = await page.locator('html').getAttribute('data-theme');
        await page.locator('#theme-toggle').click();

        const toggledTheme = await page.locator('html').getAttribute('data-theme');
        expect(toggledTheme).not.toBe(initialTheme);
        expect(await page.evaluate(() => localStorage.getItem('surrey-ai-theme'))).toBe(toggledTheme);

        await page.reload({ waitUntil: 'domcontentloaded' });
        await expect(page.locator('html')).toHaveAttribute('data-theme', toggledTheme ?? '');
      });
    } else {
      test('has no public theme toggle or persisted theme system', async ({ page }) => {
        await page.goto(site.origin, { waitUntil: 'domcontentloaded' });

        await expect(page.locator('#theme-toggle')).toHaveCount(0);
        await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
        expect(await page.evaluate(() => localStorage.getItem('surrey-ai-theme'))).toBeNull();
      });
    }
  });
}
