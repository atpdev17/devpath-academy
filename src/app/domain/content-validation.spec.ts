import {
  buildCatalog,
  ContentValidationError,
  validateContentPackage,
  validateManifest,
} from './content-validation';
import { competency, contentPackage } from './testing/fixtures';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe('content validation', () => {
  it('accepta un paquet vàlid i en construeix els índexs', () => {
    const pkg = validateContentPackage(clone(contentPackage({ competencies: [competency('a')] })));
    const catalog = buildCatalog([pkg]);
    expect(catalog.competencyById.get('a')?.name).toBe('Competència a');
    expect(catalog.packages).toEqual([
      { id: 'test-package', version: '1.0.0', title: 'Paquet de prova' },
    ]);
  });

  it('rebutja formats, versions i identificadors no vàlids', () => {
    expect(() => validateContentPackage({ ...contentPackage(), formatVersion: 2 })).toThrow(
      ContentValidationError,
    );
    expect(() => validateContentPackage({ ...contentPackage(), version: 'v1' })).toThrow(
      /semàntic/,
    );
    expect(() =>
      validateContentPackage(clone(contentPackage({ competencies: [competency('Bad Id')] }))),
    ).toThrow(/identificador no vàlid/);
  });

  it('només accepta URL https sense credencials', () => {
    const base = clone(
      contentPackage({
        competencies: [competency('a')],
      }),
    ) as unknown as Record<string, unknown>;
    const resource = {
      id: 'r',
      title: 'R',
      description: 'D',
      url: 'javascript:alert(1)',
      provider: 'P',
      specialtyIds: ['software-development'],
      topics: [],
      level: 1,
      languages: ['en'],
      type: 'documentation',
      cost: 'free',
      costNotes: '',
      prerequisites: [],
      competencyIds: ['a'],
      verifiedAt: '2026-12-08',
      availability: 'available',
      limitations: '',
      verificationNotes: '',
    };
    expect(() => validateContentPackage({ ...base, resources: [resource] })).toThrow(/URL/);
    expect(() =>
      validateContentPackage({ ...base, resources: [{ ...resource, url: 'http://example.org' }] }),
    ).toThrow(/https/);
    expect(() =>
      validateContentPackage({
        ...base,
        resources: [{ ...resource, url: 'https://user:pass@example.org' }],
      }),
    ).toThrow(/credencials/);
    expect(
      validateContentPackage({
        ...base,
        resources: [{ ...resource, url: 'https://example.org/x' }],
      }).resources[0]?.url,
    ).toBe('https://example.org/x');
  });

  it('detecta referències trencades, duplicats i cicles entre paquets', () => {
    expect(() =>
      buildCatalog([
        contentPackage({
          competencies: [
            competency('a', { requiredPrerequisites: [{ competencyId: 'missing', minLevel: 1 }] }),
          ],
        }),
      ]),
    ).toThrow(/competència inexistent: missing/);
    expect(() =>
      buildCatalog([
        contentPackage({ competencies: [competency('a')] }),
        contentPackage({ id: 'other', specialties: [], competencies: [competency('a')] }),
      ]),
    ).toThrow(/duplicat: a/);
    expect(() =>
      buildCatalog([
        contentPackage({
          competencies: [
            competency('a', { requiredPrerequisites: [{ competencyId: 'b', minLevel: 1 }] }),
            competency('b', { requiredPrerequisites: [{ competencyId: 'a', minLevel: 1 }] }),
          ],
        }),
      ]),
    ).toThrow(/cicle/);
    expect(() =>
      buildCatalog([contentPackage({ competencies: [competency('a', { areaId: 'nope' })] })]),
    ).toThrow(/àrea inexistent/);
  });

  it('valida el manifest i impedeix rutes de paquet arbitràries', () => {
    expect(
      validateManifest({
        formatVersion: 1,
        packages: [{ id: 'core', version: '1.0.0', path: 'core.json' }],
      }).packages,
    ).toHaveLength(1);
    expect(() =>
      validateManifest({
        formatVersion: 1,
        packages: [{ id: 'core', version: '1.0.0', path: '../secret.json' }],
      }),
    ).toThrow(/ruta/);
  });

  it('rebutja caràcters de control i preguntes amb una resposta inexistent', () => {
    expect(() =>
      validateContentPackage(
        clone(contentPackage({ competencies: [competency('a', { name: 'Nom\u0007' })] })),
      ),
    ).toThrow(/control/);
    expect(() =>
      validateContentPackage({
        ...clone(contentPackage()),
        diagnosticQuestions: [
          {
            id: 'q',
            competencyId: 'a',
            level: 1,
            prompt: 'P?',
            options: ['A', 'B'],
            correctOptionIndex: 2,
            explanation: 'E',
          },
        ],
      }),
    ).toThrow(/opció/);
  });
});
