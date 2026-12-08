import { expect, test } from '@playwright/test';
import { waitForDatabase } from './support/indexed-db';

test.describe('Navegació', () => {
  test('escriptori: grups de navegació i pàgina activa', async ({ page }) => {
    await page.goto('/resources');
    await waitForDatabase(page);
    const sidebar = page.getByRole('complementary', { name: 'Navegació principal' });
    for (const group of ['Aprenentatge', 'Pràctica i progrés', 'Compte']) {
      await expect(sidebar.getByRole('navigation', { name: group })).toBeVisible();
    }
    await expect(sidebar.getByRole('link', { name: 'Recursos' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByRole('navigation', { name: 'Navegació mòbil' })).toBeHidden();
  });

  test.describe('mòbil (375 px)', () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test('la barra inferior i el menú «Més» donen accés a totes les seccions', async ({ page }) => {
      await page.goto('/');
      await waitForDatabase(page);
      const tabbar = page.getByRole('navigation', { name: 'Navegació mòbil' });
      await expect(tabbar).toBeVisible();
      await expect(tabbar.getByRole('link', { name: 'Inici' })).toHaveAttribute(
        'aria-current',
        'page',
      );

      const more = tabbar.getByRole('button', { name: 'Més' });
      await expect(more).toHaveAttribute('aria-expanded', 'false');
      await more.click();
      await expect(more).toHaveAttribute('aria-expanded', 'true');
      const menu = page.getByRole('navigation', { name: 'Menú complet' });
      await expect(menu.getByRole('link')).toHaveCount(10);

      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();

      await more.click();
      await menu.getByRole('link', { name: 'Dades i backups' }).click();
      await expect(page).toHaveURL(/\/data$/);
      await expect(menu).toBeHidden();
      await expect(page.locator('h1')).toHaveCount(1);
    });
  });
});
