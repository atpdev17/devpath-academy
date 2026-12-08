import { computeAllStatuses } from './competency-status';
import { buildCatalog } from './content-validation';
import {
  buildLearningJson,
  buildLearningMarkdown,
  escapeMarkdown,
  ExportableLearnerData,
  LEARNING_EXPORT_FORMAT,
} from './exporters';
import { competency, contentPackage, evidence } from './testing/fixtures';

const catalog = buildCatalog([contentPackage({ competencies: [competency('html')] })]);
const now = new Date('2026-12-08T10:00:00Z');

function data(overrides: Partial<ExportableLearnerData> = {}): ExportableLearnerData {
  return {
    profile: null,
    claims: [],
    evidence: [],
    resourceProgress: [],
    enrollments: [],
    attempts: [],
    projects: [],
    sessions: [],
    ...overrides,
  };
}

describe('exportadors', () => {
  it('escapa el text de l’usuari perquè no s’interpreti com a Markdown o HTML', () => {
    expect(escapeMarkdown('<script>[x](y)\n# títol')).toBe('\\<script\\>\\[x\\]\\(y\\) \\# títol');
  });

  it('genera un Markdown amb metadades i estats buits honestos', () => {
    const markdown = buildLearningMarkdown(catalog, data(), new Map(), now);
    expect(markdown).toContain(`format: ${LEARNING_EXPORT_FORMAT}`);
    expect(markdown).toContain('exported: 2026-12-08T10:00:00.000Z');
    expect(markdown).toContain('Encara no hi ha competències declarades ni verificades.');
    expect(markdown).toContain('0 sessions, 0 hores en total.');
  });

  it('inclou les competències amb nivell declarat i verificat', () => {
    const recent = { createdAt: new Date('2026-12-01T00:00:00Z') };
    const records = [
      evidence('html', 'exercise', 2, recent),
      evidence('html', 'exercise', 2, recent),
    ];
    const statuses = computeAllStatuses(catalog, [], records, now);
    const markdown = buildLearningMarkdown(catalog, data({ evidence: records }), statuses, now);
    expect(markdown).toContain('| Competència html | Sense coneixements | Bàsic | No |');
  });

  it('genera un JSON versionat amb les versions del contingut', () => {
    const parsed = JSON.parse(buildLearningJson(catalog, data(), now)) as Record<string, unknown>;
    expect(parsed['format']).toBe(LEARNING_EXPORT_FORMAT);
    expect(parsed['version']).toBe(1);
    expect(parsed['content']).toEqual(catalog.packages);
  });
});
