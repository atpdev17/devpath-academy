import 'fake-indexeddb/auto';
import { TestBed } from '@angular/core/testing';
import { contentPackage, competency } from '../../domain/testing/fixtures';
import { DEV_PATH_DATABASE_NAME, DevPathDatabase } from '../storage/dev-path-database';
import { CONTENT_LOADER, ContentCatalogService } from './content-catalog.service';

function setup(files: Record<string, unknown>): ContentCatalogService {
  TestBed.configureTestingModule({
    providers: [
      { provide: DEV_PATH_DATABASE_NAME, useValue: `content-${crypto.randomUUID()}` },
      {
        provide: CONTENT_LOADER,
        useValue: async (path: string) => {
          if (!(path in files)) {
            throw new Error(`No existeix ${path}`);
          }
          return structuredClone(files[path]);
        },
      },
    ],
  });
  return TestBed.inject(ContentCatalogService);
}

describe('ContentCatalogService', () => {
  afterEach(async () => {
    const database = TestBed.inject(DevPathDatabase);
    database.close();
    await database.delete();
    TestBed.resetTestingModule();
  });

  it('carrega i valida els paquets del manifest i en registra la versió', async () => {
    const service = setup({
      'manifest.json': {
        formatVersion: 1,
        packages: [{ id: 'test-package', version: '1.0.0', path: 'test.json' }],
      },
      'test.json': contentPackage({ competencies: [competency('a')] }),
    });
    const catalog = await service.load();
    expect(catalog?.competencies).toHaveLength(1);
    expect(service.state().status).toBe('ready');
    const versions = await TestBed.inject(DevPathDatabase).contentVersions.toArray();
    expect(versions.map((item) => item.version)).toEqual(['test-package@1.0.0']);
    await service.reload();
    expect(await TestBed.inject(DevPathDatabase).contentVersions.count()).toBe(1);
  });

  it('mostra un error comprensible si el paquet no coincideix amb el manifest', async () => {
    const service = setup({
      'manifest.json': {
        formatVersion: 1,
        packages: [{ id: 'test-package', version: '2.0.0', path: 'test.json' }],
      },
      'test.json': contentPackage(),
    });
    expect(await service.load()).toBeNull();
    expect(service.state()).toMatchObject({
      status: 'error',
      message: expect.stringContaining('no coincideix'),
    });
  });

  it('no carrega contingut amb referències trencades', async () => {
    const service = setup({
      'manifest.json': {
        formatVersion: 1,
        packages: [{ id: 'test-package', version: '1.0.0', path: 'test.json' }],
      },
      'test.json': contentPackage({
        competencies: [
          competency('a', { requiredPrerequisites: [{ competencyId: 'z', minLevel: 1 }] }),
        ],
      }),
    });
    expect(await service.load()).toBeNull();
    expect(service.state()).toMatchObject({
      status: 'error',
      message: expect.stringContaining('competència inexistent'),
    });
  });
});
