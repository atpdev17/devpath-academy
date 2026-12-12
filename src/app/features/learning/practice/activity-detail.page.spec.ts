import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Activity } from '../../../domain/content-model';
import { competency, contentPackage } from '../../../domain/testing/fixtures';
import {
  CONTENT_LOADER,
  ContentCatalogService,
} from '../../../platform/learning/content-catalog.service';
import { LearningService } from '../../../platform/learning/learning.service';
import {
  DEV_PATH_DATABASE_NAME,
  DevPathDatabase,
} from '../../../platform/storage/dev-path-database';
import { ActivityDetailPage } from './activity-detail.page';

const activity: Activity = {
  id: 'ex1',
  kind: 'exercise',
  title: 'Exercici de prova',
  statement: 'Enunciat.',
  objective: 'Objectiu.',
  competencyIds: ['a'],
  level: 2,
  prerequisites: [],
  hints: ['Pista 1', 'Pista 2'],
  evaluationCriteria: ['Criteri 1', 'Criteri 2'],
  referenceSolution: 'Solució.',
  evidenceOfCompletion: 'Mostra el resultat.',
  estimatedMinutes: 20,
  portfolioOutcome: null,
};

const files: Record<string, unknown> = {
  'manifest.json': {
    formatVersion: 1,
    packages: [{ id: 'test-package', version: '1.0.0', path: 'test.json' }],
  },
  'test.json': contentPackage({ competencies: [competency('a')], activities: [activity] }),
};

async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
  for (let i = 0; i < 8; i++) {
    await fixture.whenStable();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}

describe('ActivityDetailPage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DEV_PATH_DATABASE_NAME, useValue: `act-${crypto.randomUUID()}` },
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

  it('mostra l’estat de no trobada', async () => {
    await TestBed.inject(ContentCatalogService).load();
    const fixture = TestBed.createComponent(ActivityDetailPage);
    fixture.componentRef.setInput('activityId', 'no-existeix');
    await settle(fixture);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Activitat no trobada');
  });

  it('crea evidència d’exercici en completar-lo amb tots els criteris marcats', async () => {
    await TestBed.inject(ContentCatalogService).load();
    const fixture = TestBed.createComponent(ActivityDetailPage);
    fixture.componentRef.setInput('activityId', 'ex1');
    await settle(fixture);
    const root = fixture.nativeElement as HTMLElement;
    const learning = TestBed.inject(LearningService);

    const buttonByText = (text: string) =>
      [...root.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as
        HTMLButtonElement | undefined;

    expect(learning.snapshot().attempts).toHaveLength(0);
    buttonByText('Comença')?.click();
    await settle(fixture);
    expect(learning.snapshot().attempts).toHaveLength(1);
    expect(buttonByText('Marca com a completada')?.disabled).toBe(true);

    for (const box of Array.from(root.querySelectorAll<HTMLInputElement>('input[type=checkbox]'))) {
      box.click();
      await settle(fixture);
    }
    expect(buttonByText('Marca com a completada')?.disabled).toBe(false);
    buttonByText('Marca com a completada')?.click();
    await settle(fixture);

    const evidence = learning.snapshot().evidence;
    expect(evidence).toHaveLength(1);
    expect(evidence[0]).toMatchObject({ kind: 'exercise', competencyId: 'a', level: 2 });
    expect(learning.snapshot().attempts[0].status).toBe('completed');
  });
});
