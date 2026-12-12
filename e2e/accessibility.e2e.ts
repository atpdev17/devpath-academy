import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { waitForDatabase } from './support/indexed-db';

/** Every main route, plus detail pages of real content, in both colour themes. */
const ROUTES = [
  '/',
  '/diagnostic',
  '/specialties',
  '/specialties/cybersecurity',
  '/competencies/dev.html',
  '/paths',
  '/paths/path.dev.web-foundations',
  '/resources',
  '/practice',
  '/portfolio',
  '/progress',
  '/profile',
  '/data',
];

for (const theme of ['dark', 'light'] as const) {
  test.describe(`Accessibilitat bàsica (tema ${theme})`, () => {
    for (const route of ROUTES) {
      test(`${route} no té infraccions WCAG A/AA detectables`, async ({ page }) => {
        await page.goto(route);
        await waitForDatabase(page);
        if (theme === 'light') {
          await page.getByRole('button', { name: 'Activar el tema clar' }).click();
        }
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.locator('h1')).toHaveCount(1);
        await expect(page.getByText('Carregant el contingut…')).toHaveCount(0);

        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        const summary = results.violations.map(
          (violation) =>
            `${violation.id} (${violation.impact}): ${violation.nodes
              .slice(0, 3)
              .map((node) => node.target.join(' '))
              .join(' | ')}`,
        );
        expect(summary).toEqual([]);
      });
    }
  });
}

test('el contingut educatiu es carrega i es valida en menys de 3 segons', async ({ page }) => {
  await page.goto('/resources');
  const started = Date.now();
  await expect(page.locator('li.item').first()).toBeVisible({ timeout: 10_000 });
  expect(Date.now() - started).toBeLessThan(3_000);
});

test.describe('Disseny responsiu a 375 px', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  for (const route of ROUTES) {
    test(`${route} no desborda horitzontalment`, async ({ page }) => {
      await page.goto(route);
      await waitForDatabase(page);
      await expect(page.getByText('Carregant el contingut…')).toHaveCount(0);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
