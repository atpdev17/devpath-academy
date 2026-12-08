import { inject, Injectable, InjectionToken, signal } from '@angular/core';
import { ContentCatalog } from '../../domain/content-model';
import {
  buildCatalog,
  ContentValidationError,
  validateContentPackage,
  validateManifest,
} from '../../domain/content-validation';
import { DevPathDatabase } from '../storage/dev-path-database';

/** Loads a JSON file from the content folder. Replaceable in tests. */
export type ContentLoader = (relativePath: string) => Promise<unknown>;

export const CONTENT_LOADER = new InjectionToken<ContentLoader>('CONTENT_LOADER', {
  providedIn: 'root',
  factory: () => async (relativePath: string) => {
    const url = new URL(`content/${relativePath}`, globalThis.document?.baseURI ?? '/');
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!response.ok) {
      throw new Error(`No s’ha pogut carregar ${relativePath} (HTTP ${response.status}).`);
    }
    return response.json() as Promise<unknown>;
  },
});

export type CatalogState =
  | { status: 'loading' }
  | { status: 'ready'; catalog: ContentCatalog }
  | { status: 'error'; message: string };

@Injectable({ providedIn: 'root' })
export class ContentCatalogService {
  private readonly loader = inject(CONTENT_LOADER);
  private readonly database = inject(DevPathDatabase);
  private readonly stateSignal = signal<CatalogState>({ status: 'loading' });
  private loading: Promise<ContentCatalog | null> | null = null;

  readonly state = this.stateSignal.asReadonly();

  /** Loads and validates every package once; later calls reuse the result. */
  load(): Promise<ContentCatalog | null> {
    this.loading ??= this.loadPackages();
    return this.loading;
  }

  async reload(): Promise<ContentCatalog | null> {
    this.loading = null;
    this.stateSignal.set({ status: 'loading' });
    return this.load();
  }

  private async loadPackages(): Promise<ContentCatalog | null> {
    try {
      const manifest = validateManifest(await this.loader('manifest.json'));
      const packages = await Promise.all(
        manifest.packages.map(async (entry) => {
          const pkg = validateContentPackage(await this.loader(entry.path));
          if (pkg.id !== entry.id || pkg.version !== entry.version) {
            throw new ContentValidationError(
              `manifest.${entry.id}`,
              `el paquet carregat (${pkg.id}@${pkg.version}) no coincideix amb el manifest`,
            );
          }
          return pkg;
        }),
      );
      const catalog = buildCatalog(packages);
      this.stateSignal.set({ status: 'ready', catalog });
      await this.recordVersions(catalog).catch(() => undefined);
      return catalog;
    } catch (error) {
      const message =
        error instanceof ContentValidationError
          ? `El contingut educatiu no és vàlid (${error.message}).`
          : error instanceof Error
            ? error.message
            : 'No s’ha pogut carregar el contingut educatiu.';
      this.stateSignal.set({ status: 'error', message });
      return null;
    }
  }

  /** Keeps a local record of content versions seen, without storing the content itself. */
  private async recordVersions(catalog: ContentCatalog): Promise<void> {
    await this.database.transaction('rw', this.database.contentVersions, async () => {
      for (const pkg of catalog.packages) {
        const version = `${pkg.id}@${pkg.version}`;
        const existing = await this.database.contentVersions
          .where('version')
          .equals(version)
          .first();
        if (!existing) {
          await this.database.contentVersions.add({
            id: crypto.randomUUID(),
            version,
            importedAt: new Date(),
          });
        }
      }
    });
  }
}
