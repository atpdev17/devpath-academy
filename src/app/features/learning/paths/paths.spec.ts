import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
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
import { PathDetailPage } from './path-detail.page';

const files: Record<string, unknown> = {
  'manifest.json': {
    formatVersion: 1,
    packages: [{ id: 'test-package', version: '1.0.0', path: 'test.json' }],
  },
  'test.json': contentPackage({
    competencies: [competency('a')],
    paths: [
      {
        id: 'path-a',
        kind: 'general',
        name: 'Itinerari A',
        goal: 'Objectiu A',
        description: 'Descripció',
        specialtyIds: ['software-development'],
        targets: [{ competencyId: 'a', targetLevel: 1, required: true }],
        projectIds: [],
        prerequisites: [],
        completionCriteria: ['Criteri'],
        estimatedHours: 10,
      },
    ],
  }),
};

describe('PathDetailPage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DEV_PATH_DATABASE_NAME, useValue: `paths-${crypto.randomUUID()}` },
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

  it('crea una inscripció activa en inscriure’s a un itinerari del catàleg', async () => {
    void TestBed.inject(ContentCatalogService).load();
    const fixture = TestBed.createComponent(PathDetailPage);
    fixture.componentRef.setInput('pathId', 'path-a');
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Itinerari A');
    });

    const button = [...fixture.nativeElement.querySelectorAll('button')].find((b) =>
      (b as HTMLElement).textContent?.includes('Inscriu-t’hi'),
    ) as HTMLButtonElement;
    button.click();

    const learning = TestBed.inject(LearningService);
    await vi.waitFor(() => {
      const active = learning.activeEnrollment();
      expect(active?.enrollment.pathId).toBe('path-a');
      expect(active?.enrollment.status).toBe('active');
    });
  });

  it('mostra l’estat de no trobat', async () => {
    void TestBed.inject(ContentCatalogService).load();
    const fixture = TestBed.createComponent(PathDetailPage);
    fixture.componentRef.setInput('pathId', 'missing');
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('no trobat');
    });
  });
});
