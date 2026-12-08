import { expect, test } from '@playwright/test';
import { waitForDatabase } from './support/indexed-db';

test.describe('My Developer Profile (zoneless)', () => {
  test('mostra el resultat del desat i recarrega el perfil persistit', async ({ page }) => {
    await page.goto('/profile');
    await waitForDatabase(page);

    const displayName = page.getByLabel('Nom visible');
    const timeZone = page.getByLabel('Zona horària IANA');
    await displayName.fill('Ada Lovelace');
    await timeZone.fill('Europe/Madrid');
    await page.getByRole('button', { name: 'Desar perfil' }).click();

    await expect(page.getByText(/El perfil s.ha desat localment\./)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Edita el perfil' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Desar perfil' })).toBeEnabled();

    await page.reload();
    await expect(displayName).toHaveValue('Ada Lovelace');
    await expect(timeZone).toHaveValue('Europe/Madrid');
    await expect(page.getByRole('heading', { name: 'Edita el perfil' })).toBeVisible();
  });

  test('mostra l’error de validació retornat pel repositori', async ({ page }) => {
    await page.goto('/profile');
    await waitForDatabase(page);

    await page.getByLabel('Nom visible').fill('Ada Lovelace');
    await page.getByLabel('Zona horària IANA').fill('Zona/Inexistent');
    await page.getByRole('button', { name: 'Desar perfil' }).click();

    await expect(page.getByText(/no és una zona IANA vàlida/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Desar perfil' })).toBeEnabled();
  });
});
