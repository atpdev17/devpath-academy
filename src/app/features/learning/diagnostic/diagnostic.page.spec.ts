import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { contentPackage, competency } from '../../../domain/testing/fixtures';
import {
  CONTENT_LOADER,
  ContentCatalogService,
} from '../../../platform/learning/content-catalog.service';
import { LearningRepository } from '../../../platform/learning/learning.repository';
import {
  DEV_PATH_DATABASE_NAME,
  DevPathDatabase,
} from '../../../platform/storage/dev-path-database';
import { DiagnosticPage } from './diagnostic.page';

const files: Record<string, unknown> = {
  'manifest.json': {
    formatVersion: 1,
    packages: [{ id: 'test-package', version: '1.0.0', path: 'test.json' }],
  },
  'test.json': contentPackage({
    competencies: [competency('a')],
    diagnosticQuestions: [
      {
        id: 'q1',
        competencyId: 'a',
        level: 1,
        prompt: 'Pregunta de prova?',
        options: ['Incorrecta', 'Correcta'],
        correctOptionIndex: 1,
        explanation: 'Perquè sí.',
      },
    ],
  }),
};

async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
  for (let i = 0; i < 20; i++) {
    await fixture.whenStable();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe('DiagnosticPage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DEV_PATH_DATABASE_NAME, useValue: `diag-${crypto.randomUUID()}` },
        { provide: CONTENT_LOADER, useValue: async (path: string) => structuredClone(files[path]) },
      ],
    });
  });

  afterEach(async () => {
    const database = TestBed.inject(DevPathDatabase);
    database.close();
    await database.delete();
    TestBed.resetTestingModule();
  });

  it('crea evidència per una resposta correcta i mostra el resultat', async () => {
    const repository = TestBed.inject(LearningRepository);
    await repository.saveProfile({
      goals: ['Aprendre'],
      careerGoal: 'Programar',
      specialtyIds: ['software-development'],
      hoursPerWeek: 5,
      preferredSessionMinutes: 45,
    });
    await TestBed.inject(ContentCatalogService).load();
    const fixture = TestBed.createComponent(DiagnosticPage);
    await settle(fixture);
    const root = fixture.nativeElement as HTMLElement;
    const click = async (text: string) => {
      const button = [...root.querySelectorAll('button')].find((item) =>
        item.textContent?.includes(text),
      );
      expect(button).toBeTruthy();
      button!.click();
      await settle(fixture);
    };

    await click('Desa i continua');
    const select = root.querySelector<HTMLSelectElement>('#lvl-a')!;
    select.value = '1';
    select.dispatchEvent(new Event('change'));
    await settle(fixture);
    await click('Continua');
    const radio = root.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1];
    radio.click();
    await settle(fixture);
    await click('Envia el diagnòstic');

    expect(root.textContent).toContain('Has encertat 1 de 1');
    expect(root.textContent).toContain('no abaixa mai cap nivell');
    const evidence = await TestBed.inject(DevPathDatabase).evidence.toArray();
    expect(evidence).toHaveLength(1);
    expect(evidence[0].kind).toBe('assessment');
  });
});
