import {
  ActivityKind,
  PathKind,
  ResourceAvailability,
  ResourceCost,
  ResourceType,
} from '../domain/content-model';
import {
  EnrollmentStatus,
  EvidenceKind,
  ProjectStatus,
  ResourceStatus,
} from '../domain/learner-model';
import { CompetencyLevel, levelName } from '../domain/levels';

export const COST_LABELS: Record<ResourceCost, string> = {
  free: 'Gratuït',
  freemium: 'Parcialment gratuït',
  paid: 'De pagament',
};

export const TYPE_LABELS: Record<ResourceType, string> = {
  documentation: 'Documentació',
  course: 'Curs',
  tutorial: 'Tutorial',
  'interactive-lab': 'Laboratori interactiu',
  'practice-platform': 'Plataforma de pràctica',
  ctf: 'CTF',
  book: 'Llibre',
  video: 'Vídeo',
  repository: 'Repositori',
  reference: 'Referència',
};

export const AVAILABILITY_LABELS: Record<ResourceAvailability, string> = {
  available: 'Disponible',
  unverified: 'No verificat',
  unavailable: 'No disponible',
};

export const RESOURCE_STATUS_LABELS: Record<ResourceStatus, string> = {
  pending: 'Pendent',
  started: 'Començat',
  completed: 'Completat',
};

export const EVIDENCE_LABELS: Record<EvidenceKind, string> = {
  'resource-consulted': 'Contingut consultat',
  'self-declared': 'Coneixement declarat',
  assessment: 'Coneixement verificat (diagnòstic)',
  exercise: 'Exercici completat',
  project: 'Competència demostrada en un projecte',
};

export const ACTIVITY_KIND_LABELS: Record<ActivityKind, string> = {
  exercise: 'Exercici',
  project: 'Projecte',
};

export const PATH_KIND_LABELS: Record<PathKind, string> = {
  general: 'General',
  specialization: 'Especialització',
  career: 'Objectiu professional',
  reinforcement: 'Reforç',
};

export const ENROLLMENT_STATUS_LABELS: Record<EnrollmentStatus, string> = {
  active: 'Actiu',
  paused: 'En pausa',
  completed: 'Completat',
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planned: 'Planificat',
  'in-progress': 'En curs',
  completed: 'Completat',
};

export const LANGUAGE_LABELS: Record<string, string> = {
  ca: 'Català',
  es: 'Castellà',
  en: 'Anglès',
  fr: 'Francès',
  de: 'Alemany',
  pt: 'Portuguès',
  it: 'Italià',
};

export function languageLabel(code: string): string {
  return LANGUAGE_LABELS[code] ?? code;
}

export function levelLabel(level: CompetencyLevel): string {
  return `${level} · ${levelName(level)}`;
}

export function percent(ratio: number): number {
  return Math.round(Math.min(1, Math.max(0, ratio)) * 100);
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${hours} h`;
}
