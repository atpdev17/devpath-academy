import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Resource } from '../../../domain/content-model';
import { competency, contentPackage } from '../../../domain/testing/fixtures';
import {
  CONTENT_LOADER,
  ContentCatalogService,
} from '../../../platform/learning/content-catalog.service';
import {
  DEV_PATH_DATABASE_NAME,
  DevPathDatabase,
} from '../../../platform/storage/dev-path-database';
import { ResourcesPage } from './resources.page';

function resource(id: string, cost: Resource['cost']): Resource {
  return {
    id,
    title: `Recurs ${id}`,
    description: 'Descripció',
    url: `https://example.com/${id}`,
    provider: 'Proveïdor',
    specialtyIds: ['software-development'],
    topics: ['tema'],
    level: 1,
    languages: ['ca'],
    type: 'course',
    cost,
    costNotes: '',
    prerequisites: [],
    competencyIds: ['a'],
    verifiedAt: '2026-06-01',
    availability: 'available',
    limitations: '',
    verificationNotes: '',
  };
}

const files: Record<string, unknown> = {
  'manifest.json': {
    formatVersion: 1,
    packages: [{ id: 'test-package', version: '1.0.0', path: 'test.json' }],
  },
  'test.json': contentPackage({
    competencies: [competency('a')],
    resources: [resource('gratis', 'free'), resource('pagament', 'paid')],
  }),
};

describe('ResourcesPage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DEV_PATH_DATABASE_NAME, useValue: `resources-${crypto.randomUUID()}` },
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

  it('el filtre per cost redueix la llista', async () => {
    void TestBed.inject(ContentCatalogService).load();
    const fixture = TestBed.createComponent(ResourcesPage);
    const element = fixture.nativeElement as HTMLElement;
    await vi.waitFor(async () => {
      await fixture.whenStable();
      expect(element.querySelectorAll('ul.item-list > li.item')).toHaveLength(2);
    });

    const select = element.querySelector('#f-cost') as HTMLSelectElement;
    select.value = 'paid';
    select.dispatchEvent(new Event('change'));
    await vi.waitFor(async () => {
      await fixture.whenStable();
      const items = element.querySelectorAll('ul.item-list > li.item');
      expect(items).toHaveLength(1);
      expect(items[0].textContent).toContain('Recurs pagament');
      expect(element.querySelector('#result-count')?.textContent).toContain('1 recurs trobat');
    });
  });
});
