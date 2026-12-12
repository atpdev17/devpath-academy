import { Competency, ContentPackage, CONTENT_FORMAT_VERSION } from '../content-model';
import { Evidence, EvidenceKind } from '../learner-model';
import { PositiveLevel } from '../levels';

let sequence = 0;

export function competency(id: string, overrides: Partial<Competency> = {}): Competency {
  return {
    id,
    name: `Competència ${id}`,
    description: 'Descripció de prova.',
    specialtyId: 'software-development',
    areaId: 'fundamentals',
    level: 1,
    objectives: ['Objectiu de prova.'],
    requiredPrerequisites: [],
    recommendedPrerequisites: [],
    levelCriteria: { 1: ['Criteri observable.'] },
    evidenceRequired: ['Evidència de prova.'],
    masteryCriteria: ['Criteri d’assoliment.'],
    reviewAfterDays: 180,
    ...overrides,
  };
}

export function evidence(
  competencyId: string,
  kind: EvidenceKind,
  level: PositiveLevel,
  overrides: Partial<Evidence> = {},
): Evidence {
  sequence += 1;
  return {
    id: `ev-${sequence}`,
    competencyId,
    kind,
    level,
    sourceType: 'manual',
    sourceId: `source-${sequence}`,
    note: '',
    link: null,
    createdAt: new Date('2026-06-01T00:00:00Z'),
    supersedesId: null,
    withdrawn: false,
    ...overrides,
  };
}

export function contentPackage(overrides: Partial<ContentPackage> = {}): ContentPackage {
  return {
    formatVersion: CONTENT_FORMAT_VERSION,
    id: 'test-package',
    version: '1.0.0',
    title: 'Paquet de prova',
    specialties: [
      {
        id: 'software-development',
        name: 'Desenvolupament',
        description: 'Especialitat de prova.',
        status: 'active',
        areas: [{ id: 'fundamentals', name: 'Fonaments', description: 'Àrea de prova.' }],
        notices: [],
      },
    ],
    competencies: [],
    resources: [],
    activities: [],
    paths: [],
    diagnosticQuestions: [],
    ...overrides,
  };
}
