import {
  Activity,
  Competency,
  CompetencyRequirement,
  CONTENT_FORMAT_VERSION,
  ContentCatalog,
  ContentManifest,
  ContentPackage,
  DiagnosticQuestion,
  LearningPath,
  PATH_KINDS,
  PathTarget,
  Resource,
  RESOURCE_AVAILABILITIES,
  RESOURCE_COSTS,
  RESOURCE_TYPES,
  Specialty,
  SpecialtyArea,
} from './content-model';
import { groupBy } from './competency-status';
import { isPositiveLevel, PositiveLevel } from './levels';
import { findPrerequisiteCycles } from './path-engine';

export class ContentValidationError extends Error {
  constructor(
    readonly path: string,
    message: string,
  ) {
    super(`${path}: ${message}`);
    this.name = 'ContentValidationError';
  }
}

const ID_PATTERN = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/;
const SEMVER_PATTERN = /^\d+\.\d+\.\d+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const LANGUAGE_PATTERN = /^[a-z]{2}(?:-[A-Z]{2})?$/;
const PACKAGE_PATH_PATTERN = /^[a-z0-9-]+\.json$/;
const MAX_ID = 120;
const MAX_NAME = 200;
const MAX_TEXT = 4_000;
const MAX_LIST = 200;

type Raw = Record<string, unknown>;

function fail(path: string, message: string): never {
  throw new ContentValidationError(path, message);
}

function record(value: unknown, path: string): Raw {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(path, 'ha de ser un objecte');
  }
  return value as Raw;
}

function list(value: unknown, path: string, max = MAX_LIST): unknown[] {
  if (!Array.isArray(value)) {
    fail(path, 'ha de ser una llista');
  }
  if (value.length > max) {
    fail(path, `té més de ${max} elements`);
  }
  return value;
}

function text(value: unknown, path: string, max = MAX_TEXT, allowEmpty = false): string {
  if (typeof value !== 'string') {
    fail(path, 'ha de ser un text');
  }
  if (!allowEmpty && value.trim().length === 0) {
    fail(path, 'no pot estar buit');
  }
  if (value.length > max) {
    fail(path, `supera ${max} caràcters`);
  }
  // Content is untrusted data: control characters (other than whitespace) are rejected.
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)) {
    fail(path, 'conté caràcters de control');
  }
  return value;
}

function textList(value: unknown, path: string, max = MAX_TEXT, allowEmptyList = true): string[] {
  const items = list(value, path).map((item, index) => text(item, `${path}[${index}]`, max));
  if (!allowEmptyList && items.length === 0) {
    fail(path, 'ha de contenir almenys un element');
  }
  return items;
}

function id(value: unknown, path: string): string {
  const candidate = text(value, path, MAX_ID);
  if (!ID_PATTERN.test(candidate)) {
    fail(path, `identificador no vàlid: “${candidate}”`);
  }
  return candidate;
}

function idList(value: unknown, path: string, allowEmpty = true): string[] {
  const ids = list(value, path).map((item, index) => id(item, `${path}[${index}]`));
  if (!allowEmpty && ids.length === 0) {
    fail(path, 'ha de contenir almenys un identificador');
  }
  if (new Set(ids).size !== ids.length) {
    fail(path, 'conté identificadors duplicats');
  }
  return ids;
}

function positiveLevel(value: unknown, path: string): PositiveLevel {
  if (!isPositiveLevel(value)) {
    fail(path, 'ha de ser un nivell entre 1 i 4');
  }
  return value;
}

function positiveInteger(value: unknown, path: string, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0 || value > max) {
    fail(path, `ha de ser un enter entre 1 i ${max}`);
  }
  return value;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], path: string): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    fail(path, `ha de ser un d’aquests valors: ${allowed.join(', ')}`);
  }
  return value as T;
}

function boolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') {
    fail(path, 'ha de ser un booleà');
  }
  return value;
}

/** Only public https URLs without embedded credentials are accepted. */
export function safeHttpsUrl(value: unknown, path: string): string {
  const candidate = text(value, path, 2_000);
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    fail(path, 'no és una URL vàlida');
  }
  if (url.protocol !== 'https:') {
    fail(path, 'només s’accepten URL https');
  }
  if (url.username || url.password) {
    fail(path, 'la URL no pot contenir credencials');
  }
  return url.toString();
}

function requirements(value: unknown, path: string): CompetencyRequirement[] {
  return list(value, path).map((item, index) => {
    const raw = record(item, `${path}[${index}]`);
    return {
      competencyId: id(raw['competencyId'], `${path}[${index}].competencyId`),
      minLevel: positiveLevel(raw['minLevel'], `${path}[${index}].minLevel`),
    };
  });
}

function validateArea(value: unknown, path: string): SpecialtyArea {
  const raw = record(value, path);
  return {
    id: id(raw['id'], `${path}.id`),
    name: text(raw['name'], `${path}.name`, MAX_NAME),
    description: text(raw['description'], `${path}.description`),
  };
}

function validateSpecialty(value: unknown, path: string): Specialty {
  const raw = record(value, path);
  return {
    id: id(raw['id'], `${path}.id`),
    name: text(raw['name'], `${path}.name`, MAX_NAME),
    description: text(raw['description'], `${path}.description`),
    status: oneOf(raw['status'], ['active', 'planned'] as const, `${path}.status`),
    areas: list(raw['areas'], `${path}.areas`).map((area, index) =>
      validateArea(area, `${path}.areas[${index}]`),
    ),
    notices: textList(raw['notices'], `${path}.notices`),
  };
}

function validateCompetency(value: unknown, path: string): Competency {
  const raw = record(value, path);
  const criteriaRaw = record(raw['levelCriteria'], `${path}.levelCriteria`);
  const levelCriteria: Competency['levelCriteria'] = {};
  for (const [key, criteria] of Object.entries(criteriaRaw)) {
    const level = Number(key);
    if (!isPositiveLevel(level)) {
      fail(`${path}.levelCriteria`, `nivell no vàlid: ${key}`);
    }
    levelCriteria[level] = textList(criteria, `${path}.levelCriteria.${key}`, MAX_TEXT, false);
  }
  return {
    id: id(raw['id'], `${path}.id`),
    name: text(raw['name'], `${path}.name`, MAX_NAME),
    description: text(raw['description'], `${path}.description`),
    specialtyId: id(raw['specialtyId'], `${path}.specialtyId`),
    areaId: id(raw['areaId'], `${path}.areaId`),
    level: positiveLevel(raw['level'], `${path}.level`),
    objectives: textList(raw['objectives'], `${path}.objectives`, MAX_TEXT, false),
    requiredPrerequisites: requirements(
      raw['requiredPrerequisites'],
      `${path}.requiredPrerequisites`,
    ),
    recommendedPrerequisites: requirements(
      raw['recommendedPrerequisites'],
      `${path}.recommendedPrerequisites`,
    ),
    levelCriteria,
    evidenceRequired: textList(
      raw['evidenceRequired'],
      `${path}.evidenceRequired`,
      MAX_TEXT,
      false,
    ),
    masteryCriteria: textList(raw['masteryCriteria'], `${path}.masteryCriteria`, MAX_TEXT, false),
    reviewAfterDays: positiveInteger(raw['reviewAfterDays'], `${path}.reviewAfterDays`, 3_650),
  };
}

function validateResource(value: unknown, path: string): Resource {
  const raw = record(value, path);
  const verifiedAt = text(raw['verifiedAt'], `${path}.verifiedAt`, 10);
  if (!DATE_PATTERN.test(verifiedAt) || Number.isNaN(Date.parse(verifiedAt))) {
    fail(`${path}.verifiedAt`, 'ha de ser una data AAAA-MM-DD');
  }
  const languages = textList(raw['languages'], `${path}.languages`, 5, false);
  languages.forEach((language, index) => {
    if (!LANGUAGE_PATTERN.test(language)) {
      fail(`${path}.languages[${index}]`, 'codi d’idioma no vàlid');
    }
  });
  return {
    id: id(raw['id'], `${path}.id`),
    title: text(raw['title'], `${path}.title`, MAX_NAME),
    description: text(raw['description'], `${path}.description`),
    url: safeHttpsUrl(raw['url'], `${path}.url`),
    provider: text(raw['provider'], `${path}.provider`, MAX_NAME),
    specialtyIds: idList(raw['specialtyIds'], `${path}.specialtyIds`, false),
    topics: textList(raw['topics'], `${path}.topics`, 60),
    level: positiveLevel(raw['level'], `${path}.level`),
    languages,
    type: oneOf(raw['type'], RESOURCE_TYPES, `${path}.type`),
    cost: oneOf(raw['cost'], RESOURCE_COSTS, `${path}.cost`),
    costNotes: text(raw['costNotes'], `${path}.costNotes`, MAX_TEXT, true),
    prerequisites: textList(raw['prerequisites'], `${path}.prerequisites`),
    competencyIds: idList(raw['competencyIds'], `${path}.competencyIds`, false),
    verifiedAt,
    availability: oneOf(raw['availability'], RESOURCE_AVAILABILITIES, `${path}.availability`),
    limitations: text(raw['limitations'], `${path}.limitations`, MAX_TEXT, true),
    verificationNotes: text(raw['verificationNotes'], `${path}.verificationNotes`, MAX_TEXT, true),
  };
}

function nullableText(value: unknown, path: string): string | null {
  return value === null ? null : text(value, path, 20_000);
}

function validateActivity(value: unknown, path: string): Activity {
  const raw = record(value, path);
  const kind = oneOf(raw['kind'], ['exercise', 'project'] as const, `${path}.kind`);
  const portfolioOutcome = nullableText(raw['portfolioOutcome'], `${path}.portfolioOutcome`);
  if (kind === 'project' && portfolioOutcome === null) {
    fail(`${path}.portfolioOutcome`, 'un projecte ha de definir el resultat de portafolis');
  }
  return {
    id: id(raw['id'], `${path}.id`),
    kind,
    title: text(raw['title'], `${path}.title`, MAX_NAME),
    statement: text(raw['statement'], `${path}.statement`, 20_000),
    objective: text(raw['objective'], `${path}.objective`),
    competencyIds: idList(raw['competencyIds'], `${path}.competencyIds`, false),
    level: positiveLevel(raw['level'], `${path}.level`),
    prerequisites: requirements(raw['prerequisites'], `${path}.prerequisites`),
    hints: textList(raw['hints'], `${path}.hints`),
    evaluationCriteria: textList(
      raw['evaluationCriteria'],
      `${path}.evaluationCriteria`,
      MAX_TEXT,
      false,
    ),
    referenceSolution: nullableText(raw['referenceSolution'], `${path}.referenceSolution`),
    evidenceOfCompletion: text(raw['evidenceOfCompletion'], `${path}.evidenceOfCompletion`),
    estimatedMinutes: positiveInteger(raw['estimatedMinutes'], `${path}.estimatedMinutes`, 60_000),
    portfolioOutcome,
  };
}

function validateTarget(value: unknown, path: string): PathTarget {
  const raw = record(value, path);
  return {
    competencyId: id(raw['competencyId'], `${path}.competencyId`),
    targetLevel: positiveLevel(raw['targetLevel'], `${path}.targetLevel`),
    required: boolean(raw['required'], `${path}.required`),
  };
}

function validatePath(value: unknown, path: string): LearningPath {
  const raw = record(value, path);
  return {
    id: id(raw['id'], `${path}.id`),
    kind: oneOf(raw['kind'], PATH_KINDS, `${path}.kind`),
    name: text(raw['name'], `${path}.name`, MAX_NAME),
    goal: text(raw['goal'], `${path}.goal`),
    description: text(raw['description'], `${path}.description`),
    specialtyIds: idList(raw['specialtyIds'], `${path}.specialtyIds`, false),
    targets: list(raw['targets'], `${path}.targets`).map((target, index) =>
      validateTarget(target, `${path}.targets[${index}]`),
    ),
    projectIds: idList(raw['projectIds'], `${path}.projectIds`),
    prerequisites: requirements(raw['prerequisites'], `${path}.prerequisites`),
    completionCriteria: textList(
      raw['completionCriteria'],
      `${path}.completionCriteria`,
      MAX_TEXT,
      false,
    ),
    estimatedHours: positiveInteger(raw['estimatedHours'], `${path}.estimatedHours`, 10_000),
  };
}

function validateQuestion(value: unknown, path: string): DiagnosticQuestion {
  const raw = record(value, path);
  const options = textList(raw['options'], `${path}.options`, 1_000, false);
  if (options.length < 2 || options.length > 6) {
    fail(`${path}.options`, 'ha de tenir entre 2 i 6 opcions');
  }
  const correct = raw['correctOptionIndex'];
  if (
    typeof correct !== 'number' ||
    !Number.isInteger(correct) ||
    correct < 0 ||
    correct >= options.length
  ) {
    fail(`${path}.correctOptionIndex`, 'ha d’apuntar a una opció existent');
  }
  return {
    id: id(raw['id'], `${path}.id`),
    competencyId: id(raw['competencyId'], `${path}.competencyId`),
    level: positiveLevel(raw['level'], `${path}.level`),
    prompt: text(raw['prompt'], `${path}.prompt`),
    options,
    correctOptionIndex: correct,
    explanation: text(raw['explanation'], `${path}.explanation`),
  };
}

function optionalList<T>(
  raw: Raw,
  key: string,
  path: string,
  validate: (value: unknown, path: string) => T,
): T[] {
  if (raw[key] === undefined) {
    return [];
  }
  return list(raw[key], `${path}.${key}`, 2_000).map((item, index) =>
    validate(item, `${path}.${key}[${index}]`),
  );
}

/** Validates the structure of one package. Cross-package references are checked in buildCatalog. */
export function validateContentPackage(value: unknown): ContentPackage {
  const raw = record(value, 'package');
  if (raw['formatVersion'] !== CONTENT_FORMAT_VERSION) {
    fail('package.formatVersion', `format no compatible (s’esperava ${CONTENT_FORMAT_VERSION})`);
  }
  const packageId = id(raw['id'], 'package.id');
  const path = `package(${packageId})`;
  const version = text(raw['version'], `${path}.version`, 20);
  if (!SEMVER_PATTERN.test(version)) {
    fail(`${path}.version`, 'ha de seguir el format semàntic X.Y.Z');
  }
  return {
    formatVersion: CONTENT_FORMAT_VERSION,
    id: packageId,
    version,
    title: text(raw['title'], `${path}.title`, MAX_NAME),
    specialties: optionalList(raw, 'specialties', path, validateSpecialty),
    competencies: optionalList(raw, 'competencies', path, validateCompetency),
    resources: optionalList(raw, 'resources', path, validateResource),
    activities: optionalList(raw, 'activities', path, validateActivity),
    paths: optionalList(raw, 'paths', path, validatePath),
    diagnosticQuestions: optionalList(raw, 'diagnosticQuestions', path, validateQuestion),
  };
}

export function validateManifest(value: unknown): ContentManifest {
  const raw = record(value, 'manifest');
  if (raw['formatVersion'] !== CONTENT_FORMAT_VERSION) {
    fail('manifest.formatVersion', `format no compatible (s’esperava ${CONTENT_FORMAT_VERSION})`);
  }
  const packages = list(raw['packages'], 'manifest.packages', 100).map((item, index) => {
    const entry = record(item, `manifest.packages[${index}]`);
    const path = text(entry['path'], `manifest.packages[${index}].path`, 100);
    if (!PACKAGE_PATH_PATTERN.test(path)) {
      fail(`manifest.packages[${index}].path`, 'ruta de paquet no permesa');
    }
    const version = text(entry['version'], `manifest.packages[${index}].version`, 20);
    if (!SEMVER_PATTERN.test(version)) {
      fail(`manifest.packages[${index}].version`, 'ha de seguir el format semàntic X.Y.Z');
    }
    return { id: id(entry['id'], `manifest.packages[${index}].id`), version, path };
  });
  if (new Set(packages.map((entry) => entry.id)).size !== packages.length) {
    fail('manifest.packages', 'conté paquets duplicats');
  }
  return { formatVersion: CONTENT_FORMAT_VERSION, packages };
}

function uniqueIndex<T extends { id: string }>(items: T[], label: string): Map<string, T> {
  const index = new Map<string, T>();
  for (const item of items) {
    if (index.has(item.id)) {
      fail(label, `identificador duplicat: ${item.id}`);
    }
    index.set(item.id, item);
  }
  return index;
}

/** Merges packages and checks every cross reference. Throws on the first broken reference. */
export function buildCatalog(packages: readonly ContentPackage[]): ContentCatalog {
  const specialties = packages.flatMap((pkg) => pkg.specialties);
  const competencies = packages.flatMap((pkg) => pkg.competencies);
  const resources = packages.flatMap((pkg) => pkg.resources);
  const activities = packages.flatMap((pkg) => pkg.activities);
  const paths = packages.flatMap((pkg) => pkg.paths);
  const diagnosticQuestions = packages.flatMap((pkg) => pkg.diagnosticQuestions);

  const specialtyById = uniqueIndex(specialties, 'specialties');
  const competencyById = uniqueIndex(competencies, 'competencies');
  const resourceById = uniqueIndex(resources, 'resources');
  const activityById = uniqueIndex(activities, 'activities');
  const pathById = uniqueIndex(paths, 'paths');
  uniqueIndex(diagnosticQuestions, 'diagnosticQuestions');

  const assertSpecialty = (specialtyId: string, path: string): void => {
    if (!specialtyById.has(specialtyId)) {
      fail(path, `especialitat inexistent: ${specialtyId}`);
    }
  };
  const assertCompetency = (competencyId: string, path: string): void => {
    if (!competencyById.has(competencyId)) {
      fail(path, `competència inexistent: ${competencyId}`);
    }
  };
  const assertRequirements = (items: readonly CompetencyRequirement[], path: string): void =>
    items.forEach((item) => assertCompetency(item.competencyId, path));

  for (const specialty of specialties) {
    uniqueIndex(specialty.areas, `specialties.${specialty.id}.areas`);
  }
  for (const competency of competencies) {
    const path = `competencies.${competency.id}`;
    assertSpecialty(competency.specialtyId, path);
    const specialty = specialtyById.get(competency.specialtyId);
    if (!specialty?.areas.some((area) => area.id === competency.areaId)) {
      fail(path, `àrea inexistent: ${competency.areaId}`);
    }
    assertRequirements(competency.requiredPrerequisites, path);
    assertRequirements(competency.recommendedPrerequisites, path);
    if (
      [...competency.requiredPrerequisites, ...competency.recommendedPrerequisites].some(
        (requirement) => requirement.competencyId === competency.id,
      )
    ) {
      fail(path, 'no pot ser prerequisit d’ella mateixa');
    }
  }
  const cycles = findPrerequisiteCycles(competencies);
  if (cycles.length > 0) {
    fail('competencies', `cicle de prerequisits obligatoris: ${cycles[0]?.join(' → ')}`);
  }
  for (const resource of resources) {
    const path = `resources.${resource.id}`;
    resource.specialtyIds.forEach((specialtyId) => assertSpecialty(specialtyId, path));
    resource.competencyIds.forEach((competencyId) => assertCompetency(competencyId, path));
  }
  for (const activity of activities) {
    const path = `activities.${activity.id}`;
    activity.competencyIds.forEach((competencyId) => assertCompetency(competencyId, path));
    assertRequirements(activity.prerequisites, path);
  }
  for (const learningPath of paths) {
    const path = `paths.${learningPath.id}`;
    learningPath.specialtyIds.forEach((specialtyId) => assertSpecialty(specialtyId, path));
    learningPath.targets.forEach((target) => assertCompetency(target.competencyId, path));
    assertRequirements(learningPath.prerequisites, path);
    if (learningPath.targets.length === 0) {
      fail(path, 'ha de tenir almenys una competència objectiu');
    }
    if (
      new Set(learningPath.targets.map((target) => target.competencyId)).size !==
      learningPath.targets.length
    ) {
      fail(path, 'té competències objectiu duplicades');
    }
    for (const projectId of learningPath.projectIds) {
      if (activityById.get(projectId)?.kind !== 'project') {
        fail(path, `projecte inexistent: ${projectId}`);
      }
    }
  }
  diagnosticQuestions.forEach((question) =>
    assertCompetency(question.competencyId, `diagnosticQuestions.${question.id}`),
  );

  const byCompetency = <T extends { competencyIds: string[] }>(items: T[]): Map<string, T[]> => {
    const index = new Map<string, T[]>();
    for (const item of items) {
      for (const competencyId of item.competencyIds) {
        index.set(competencyId, [...(index.get(competencyId) ?? []), item]);
      }
    }
    return index;
  };

  return {
    packages: packages.map(({ id: packageId, version, title }) => ({
      id: packageId,
      version,
      title,
    })),
    specialties,
    competencies,
    resources,
    activities,
    paths,
    diagnosticQuestions,
    specialtyById,
    competencyById,
    resourceById,
    activityById,
    pathById,
    resourcesByCompetency: byCompetency(resources),
    activitiesByCompetency: byCompetency(activities),
    questionsByCompetency: groupBy(diagnosticQuestions, (question) => question.competencyId),
  };
}
