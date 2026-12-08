import { computeAllStatuses } from './competency-status';
import { buildCatalog, validateContentPackage, validateManifest } from './content-validation';
import { computeGaps } from './path-engine';
import coreJson from '../../../public/content/core.json';
import cybersecurityJson from '../../../public/content/cybersecurity.json';
import manifestJson from '../../../public/content/manifest.json';
import resourcesJson from '../../../public/content/resources.json';
import softwareDevelopmentJson from '../../../public/content/software-development.json';

/** Integrity checks over the real content shipped in public/content. */
const files: Record<string, unknown> = {
  'core.json': coreJson,
  'software-development.json': softwareDevelopmentJson,
  'cybersecurity.json': cybersecurityJson,
  'resources.json': resourcesJson,
};
const readJson = (file: string): unknown => {
  if (!(file in files)) {
    throw new Error(`El manifest referencia ${file}, que no és a la prova d’integritat.`);
  }
  return structuredClone(files[file]);
};

const manifest = validateManifest(structuredClone(manifestJson));
const packages = manifest.packages.map((entry) => {
  const pkg = validateContentPackage(readJson(entry.path));
  return { entry, pkg };
});
const catalog = buildCatalog(packages.map(({ pkg }) => pkg));

describe('paquets de contingut publicats', () => {
  it('coincideixen amb el manifest i es validen sense referències trencades', () => {
    for (const { entry, pkg } of packages) {
      expect(pkg.id).toBe(entry.id);
      expect(pkg.version).toBe(entry.version);
    }
    expect(catalog.specialties.filter((s) => s.status === 'active').map((s) => s.id)).toEqual([
      'software-development',
      'cybersecurity',
    ]);
  });

  it('cobreixen cada competència activa amb criteris, preguntes, exercicis i recursos', () => {
    for (const competency of catalog.competencies) {
      expect(Object.keys(competency.levelCriteria).sort(), competency.id).toEqual([
        '1',
        '2',
        '3',
        '4',
      ]);
      expect(catalog.questionsByCompetency.get(competency.id)?.length ?? 0, competency.id).toBe(3);
      expect(
        catalog.activitiesByCompetency.get(competency.id)?.length ?? 0,
        competency.id,
      ).toBeGreaterThan(0);
      expect(
        catalog.resourcesByCompetency.get(competency.id)?.length ?? 0,
        competency.id,
      ).toBeGreaterThan(0);
    }
  });

  it('defineix exercicis amb pistes progressives i projectes amb resultat de portafolis', () => {
    for (const activity of catalog.activities) {
      expect(activity.hints.length, activity.id).toBeGreaterThanOrEqual(2);
      expect(activity.evaluationCriteria.length, activity.id).toBeGreaterThanOrEqual(3);
      if (activity.kind === 'project') {
        expect(activity.portfolioOutcome, activity.id).not.toBeNull();
      }
    }
  });

  it('manté els itineraris resolubles des de zero', () => {
    const statuses = computeAllStatuses(catalog, [], [], new Date());
    for (const path of catalog.paths) {
      const gaps = computeGaps(path.targets, statuses, catalog);
      expect(
        gaps.some((gap) => gap.unlocked),
        path.id,
      ).toBe(true);
    }
  });

  it('no inclou URL insegures ni declara gratuït el que té parts de pagament sense notes', () => {
    for (const resource of catalog.resources) {
      expect(resource.url.startsWith('https://'), resource.id).toBe(true);
      if (resource.cost === 'freemium') {
        expect(resource.costNotes.trim().length, resource.id).toBeGreaterThan(0);
      }
    }
  });
});
