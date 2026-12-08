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
import { ProgressPage } from './progress.page';

const files: Record<string, unknown> = {
  'manifest.json': {
    formatVersion: 1,
    packages: [{ id: 'test-package', version: '1.0.0', path: 'test.json' }],
  },
  'test.json': contentPackage({ competencies: [competency('a')] }),
};

async function settle(fixture: { whenStable(): Promise<unknown>; detectChanges(): void }) {
  for (let i = 0; i < 8; i++) {
    await fixture.whenStable();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
}

describe('ProgressPage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DEV_PATH_DATABASE_NAME, useValue: `prog-${crypto.randomUUID()}` },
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

  it('mostra l’estat buit sense dades', async () => {
    await TestBed.inject(ContentCatalogService).load();
    const fixture = TestBed.createComponent(ProgressPage);
    await settle(fixture);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Encara no hi ha evidències',
    );
  });

  it('exigeix un motiu per retirar una evidència', async () => {
    await TestBed.inject(ContentCatalogService).load();
    const learning = TestBed.inject(LearningService);
    await TestBed.inject(DevPathDatabase).evidence.add({
      id: 'ev-1',
      competencyId: 'a',
      kind: 'exercise',
      level: 2,
      sourceType: 'activity',
      sourceId: 'ex1',
      note: '',
      link: null,
      createdAt: new Date(),
      supersedesId: null,
      withdrawn: false,
    });

    const fixture = TestBed.createComponent(ProgressPage);
    await settle(fixture);
    const root = fixture.nativeElement as HTMLElement;
    const buttonByText = (text: string) =>
      [...root.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as
        HTMLButtonElement | undefined;

    buttonByText('Retira')?.click();
    await settle(fixture);
    buttonByText('Confirma la retirada')?.click();
    await settle(fixture);
    expect(root.querySelector('[role=alert]')?.textContent).toContain('motiu');
    expect(learning.snapshot().evidence).toHaveLength(1);

    const input = root.querySelector<HTMLInputElement>('input[id^=reason-]');
    expect(input).not.toBeNull();
    input!.value = 'Error en marcar-la';
    input!.dispatchEvent(new Event('input'));
    await settle(fixture);
    buttonByText('Confirma la retirada')?.click();
    await settle(fixture);
    expect(learning.snapshot().evidence).toHaveLength(2);
    expect(learning.snapshot().evidence.some((item) => item.withdrawn)).toBe(true);
  });
});
