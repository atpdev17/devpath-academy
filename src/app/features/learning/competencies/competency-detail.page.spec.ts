import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { contentPackage, competency } from '../../../domain/testing/fixtures';
import {
  CONTENT_LOADER,
  ContentCatalogService,
} from '../../../platform/learning/content-catalog.service';
import {
  DEV_PATH_DATABASE_NAME,
  DevPathDatabase,
} from '../../../platform/storage/dev-path-database';
import { CompetencyDetailPage } from './competency-detail.page';

const files: Record<string, unknown> = {
  'manifest.json': {
    formatVersion: 1,
    packages: [{ id: 'test-package', version: '1.0.0', path: 'test.json' }],
  },
  'test.json': contentPackage({ competencies: [competency('a')] }),
};

async function render(id: string) {
  await TestBed.inject(ContentCatalogService).load();
  const fixture = TestBed.createComponent(CompetencyDetailPage);
  fixture.componentRef.setInput('competencyId', id);
  for (let i = 0; i < 20; i++) {
    await fixture.whenStable();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return fixture.nativeElement as HTMLElement;
}

describe('CompetencyDetailPage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DEV_PATH_DATABASE_NAME, useValue: `comp-${crypto.randomUUID()}` },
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

  it('mostra l’estat de no trobada per a un identificador desconegut', async () => {
    const root = await render('inexistent');
    expect(root.querySelector('h1')?.textContent).toContain('Competència no trobada');
  });

  it('mostra la competència existent', async () => {
    const root = await render('a');
    expect(root.querySelector('h1')?.textContent).toContain('Competència a');
  });
});
