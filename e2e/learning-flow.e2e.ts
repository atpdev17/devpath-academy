import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { waitForDatabase } from './support/indexed-db';

interface Question {
  id: string;
  competencyId: string;
  level: number;
  prompt: string;
  options: string[];
  correctOptionIndex: number;
}

const softwareDevelopment = JSON.parse(
  readFileSync('public/content/software-development.json', 'utf8'),
) as { diagnosticQuestions: Question[] };
const htmlQuestion = softwareDevelopment.diagnosticQuestions.find(
  (question) => question.id === 'q.dev.html.1',
) as Question;

test.describe('Flux principal d’aprenentatge', () => {
  test('diagnòstic, itinerari, exercici i progrés persistents', async ({ page }) => {
    // 1. Diagnostic: profile, self-assessment and one correct answer.
    await page.goto('/diagnostic');
    await waitForDatabase(page);
    await page.getByLabel('Objectius (un per línia)').fill('Aprendre desenvolupament web');
    await page.getByRole('checkbox', { name: 'Desenvolupament de programari' }).check();
    await page.getByRole('button', { name: 'Desa i continua' }).click();

    await page.getByLabel('HTML semàntic').selectOption('1');
    await page.getByRole('button', { name: 'Continua' }).click();

    const fieldset = page.getByRole('group', { name: htmlQuestion.prompt });
    await fieldset
      .getByRole('radio', { name: htmlQuestion.options[htmlQuestion.correctOptionIndex] })
      .check();
    await page.getByRole('button', { name: 'Envia el diagnòstic' }).click();
    await expect(page.getByText(/Has encertat 1 de 1/)).toBeVisible();

    // 2. Enrol in a catalogue path; recommended prerequisites never block it.
    await page.goto('/paths/path.dev.web-foundations');
    await page.getByRole('button', { name: /Inscriu-t.hi i activa.l/ }).click();
    await expect(page.getByText('Actiu').first()).toBeVisible();

    await page.goto('/');
    await expect(page.locator('.hero-path-name')).toHaveText('Fonaments del desenvolupament web');

    // 3. Exercise: progressive hint, every criterion, completion creates evidence.
    await page.goto('/practice/ex.html.semantic-page');
    await page.getByRole('button', { name: 'Comença', exact: true }).click();
    await page.getByRole('button', { name: 'Mostra la pista següent' }).click();
    await expect(page.getByText(/1 de 3/)).toBeVisible();
    const complete = page.getByRole('button', { name: 'Marca com a completada' });
    await expect(complete).toBeDisabled();
    const criteria = page.getByRole('checkbox');
    const count = await criteria.count();
    for (let index = 0; index < count; index += 1) {
      await criteria.nth(index).check();
      await expect(criteria.nth(index)).toBeChecked();
    }
    await complete.click();
    await expect(page.getByText(/Activitat completada/)).toBeVisible();

    // 4. Progress survives a reload and keeps both kinds of evidence.
    await page.goto('/progress');
    await page.reload();
    await waitForDatabase(page);
    await expect(page.getByText('Exercici completat').first()).toBeVisible();
    await expect(page.getByText('Coneixement verificat (diagnòstic)').first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'HTML semàntic' }).first()).toBeVisible();
  });
});
