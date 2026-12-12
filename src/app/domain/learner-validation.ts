import { PATH_KINDS, RESOURCE_COSTS, RESOURCE_TYPES } from './content-model';
import {
  ActivityAttempt,
  CompetencyClaim,
  CustomResource,
  Evidence,
  EVIDENCE_KINDS,
  LEARNER_PROFILE_ID,
  LearnerProfile,
  MAX_FREE_TEXT_LENGTH,
  MAX_SHORT_TEXT_LENGTH,
  PathEnrollment,
  PortfolioProject,
  PROJECT_STATUSES,
  RESOURCE_STATUSES,
  ResourceProgress,
  StudySession,
} from './learner-model';
import { isCompetencyLevel, isPositiveLevel } from './levels';

/** Raised when stored or imported personal learning data is malformed. */
export class LearnerDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LearnerDataError';
  }
}

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/;

type Raw = Record<string, unknown>;

function check(condition: boolean, message: string): asserts condition {
  if (!condition) {
    throw new LearnerDataError(message);
  }
}

function isRecord(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

function isText(value: unknown, max: number, allowEmpty = true): value is string {
  return typeof value === 'string' && value.length <= max && (allowEmpty || value.trim() !== '');
}

function isDate(value: unknown): value is Date {
  return value instanceof Date && Number.isFinite(value.getTime());
}

function isNullableDate(value: unknown): boolean {
  return value === null || isDate(value);
}

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length <= 500 && value.every(isId);
}

function isTextList(value: unknown, max = MAX_SHORT_TEXT_LENGTH): value is string[] {
  return Array.isArray(value) && value.length <= 100 && value.every((item) => isText(item, max));
}

/** Accepts only http(s) links without credentials. Returns true for null. */
export function isSafeLink(value: unknown): boolean {
  if (value === null) {
    return true;
  }
  if (typeof value !== 'string' || value.length > 2_000) {
    return false;
  }
  try {
    const url = new URL(value);
    return (
      (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password
    );
  } catch {
    return false;
  }
}

function isTargets(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length <= 500 &&
    value.every(
      (target) =>
        isRecord(target) &&
        isId(target['competencyId']) &&
        isPositiveLevel(target['targetLevel']) &&
        typeof target['required'] === 'boolean',
    )
  );
}

export function assertLearnerProfile(value: unknown): asserts value is LearnerProfile {
  check(isRecord(value), 'El perfil d’aprenentatge no és un objecte vàlid.');
  const availability = value['availability'];
  check(
    value['id'] === LEARNER_PROFILE_ID &&
      isTextList(value['goals']) &&
      isText(value['careerGoal'], MAX_SHORT_TEXT_LENGTH * 2) &&
      isIdList(value['specialtyIds']) &&
      isRecord(availability) &&
      typeof availability['hoursPerWeek'] === 'number' &&
      availability['hoursPerWeek'] >= 0 &&
      availability['hoursPerWeek'] <= 100 &&
      typeof availability['preferredSessionMinutes'] === 'number' &&
      availability['preferredSessionMinutes'] >= 5 &&
      availability['preferredSessionMinutes'] <= 600 &&
      (value['activePathEnrollmentId'] === null || isId(value['activePathEnrollmentId'])) &&
      isNullableDate(value['diagnosticCompletedAt']) &&
      isDate(value['createdAt']) &&
      isDate(value['updatedAt']),
    'El perfil d’aprenentatge té camps invàlids.',
  );
}

export function assertCompetencyClaim(value: unknown): asserts value is CompetencyClaim {
  check(
    isRecord(value) &&
      isId(value['id']) &&
      isId(value['competencyId']) &&
      isCompetencyLevel(value['level']) &&
      isText(value['note'], MAX_FREE_TEXT_LENGTH) &&
      isDate(value['createdAt']),
    'El backup conté un nivell declarat invàlid.',
  );
}

export function assertEvidence(value: unknown): asserts value is Evidence {
  check(
    isRecord(value) &&
      isId(value['id']) &&
      isId(value['competencyId']) &&
      typeof value['kind'] === 'string' &&
      (EVIDENCE_KINDS as readonly string[]).includes(value['kind']) &&
      isPositiveLevel(value['level']) &&
      ['resource', 'activity', 'question', 'project', 'manual'].includes(
        value['sourceType'] as string,
      ) &&
      (value['sourceId'] === null || isId(value['sourceId'])) &&
      isText(value['note'], MAX_FREE_TEXT_LENGTH) &&
      isSafeLink(value['link']) &&
      isDate(value['createdAt']) &&
      (value['supersedesId'] === null || isId(value['supersedesId'])) &&
      typeof value['withdrawn'] === 'boolean',
    'El backup conté una evidència invàlida.',
  );
}

export function assertResourceProgress(value: unknown): asserts value is ResourceProgress {
  check(
    isRecord(value) &&
      isId(value['resourceId']) &&
      (RESOURCE_STATUSES as readonly unknown[]).includes(value['status']) &&
      isText(value['note'], MAX_FREE_TEXT_LENGTH) &&
      isNullableDate(value['startedAt']) &&
      isNullableDate(value['completedAt']) &&
      isDate(value['updatedAt']),
    'El backup conté un progrés de recurs invàlid.',
  );
}

export function assertCustomResource(value: unknown): asserts value is CustomResource {
  check(
    isRecord(value) &&
      isId(value['id']) &&
      isText(value['title'], 200, false) &&
      isText(value['description'], MAX_FREE_TEXT_LENGTH) &&
      typeof value['url'] === 'string' &&
      value['url'] !== '' &&
      isSafeLink(value['url']) &&
      isText(value['provider'], 200) &&
      isIdList(value['specialtyIds']) &&
      isTextList(value['topics'], 60) &&
      isPositiveLevel(value['level']) &&
      isTextList(value['languages'], 5) &&
      (RESOURCE_TYPES as readonly unknown[]).includes(value['type']) &&
      (RESOURCE_COSTS as readonly unknown[]).includes(value['cost']) &&
      isIdList(value['competencyIds']) &&
      isDate(value['createdAt']) &&
      isDate(value['updatedAt']),
    'El backup conté un recurs personalitzat invàlid.',
  );
}

export function assertPathEnrollment(value: unknown): asserts value is PathEnrollment {
  check(
    isRecord(value) &&
      isId(value['id']) &&
      (value['pathId'] === null || isId(value['pathId'])) &&
      isText(value['name'], 200, false) &&
      isText(value['goal'], MAX_SHORT_TEXT_LENGTH * 2) &&
      isTargets(value['customTargets']) &&
      ['active', 'paused', 'completed'].includes(value['status'] as string) &&
      isDate(value['startedAt']) &&
      isDate(value['updatedAt']) &&
      isNullableDate(value['completedAt']),
    'El backup conté un itinerari invàlid.',
  );
  check(
    value['pathId'] !== null || (value['customTargets'] as unknown[]).length > 0,
    'Un itinerari personalitzat ha de tenir competències objectiu.',
  );
}

export function assertActivityAttempt(value: unknown): asserts value is ActivityAttempt {
  check(
    isRecord(value) &&
      isId(value['id']) &&
      isId(value['activityId']) &&
      ['started', 'submitted', 'completed'].includes(value['status'] as string) &&
      typeof value['hintsRevealed'] === 'number' &&
      Number.isInteger(value['hintsRevealed']) &&
      value['hintsRevealed'] >= 0 &&
      value['hintsRevealed'] <= 50 &&
      Array.isArray(value['criteriaMet']) &&
      value['criteriaMet'].every(
        (index: unknown) => typeof index === 'number' && Number.isInteger(index) && index >= 0,
      ) &&
      typeof value['solutionViewed'] === 'boolean' &&
      isText(value['answer'], MAX_FREE_TEXT_LENGTH) &&
      isText(value['reflection'], MAX_FREE_TEXT_LENGTH) &&
      isSafeLink(value['link']) &&
      isDate(value['startedAt']) &&
      isDate(value['updatedAt']) &&
      isNullableDate(value['completedAt']),
    'El backup conté un intent d’activitat invàlid.',
  );
}

export function assertPortfolioProject(value: unknown): asserts value is PortfolioProject {
  check(
    isRecord(value) &&
      isId(value['id']) &&
      (value['activityId'] === null || isId(value['activityId'])) &&
      isText(value['title'], 200, false) &&
      isText(value['description'], MAX_FREE_TEXT_LENGTH) &&
      (PROJECT_STATUSES as readonly unknown[]).includes(value['status']) &&
      isTextList(value['technologies'], 60) &&
      isIdList(value['competencyIds']) &&
      isSafeLink(value['repositoryUrl']) &&
      isSafeLink(value['resultUrl']) &&
      isText(value['reflection'], MAX_FREE_TEXT_LENGTH) &&
      isDate(value['startedAt']) &&
      isDate(value['updatedAt']) &&
      isNullableDate(value['completedAt']),
    'El backup conté un projecte invàlid.',
  );
}

export function assertStudySession(value: unknown): asserts value is StudySession {
  check(
    isRecord(value) &&
      isId(value['id']) &&
      isDate(value['startedAt']) &&
      typeof value['durationMinutes'] === 'number' &&
      Number.isInteger(value['durationMinutes']) &&
      value['durationMinutes'] > 0 &&
      value['durationMinutes'] <= 24 * 60 &&
      isIdList(value['competencyIds']) &&
      isIdList(value['resourceIds']) &&
      isIdList(value['activityIds']) &&
      isText(value['note'], MAX_FREE_TEXT_LENGTH),
    'El backup conté una sessió d’estudi invàlida.',
  );
}

export const PATH_KIND_VALUES = PATH_KINDS;
