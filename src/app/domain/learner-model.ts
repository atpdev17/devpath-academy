import { CompetencyLevel, PositiveLevel } from './levels';
import { PathTarget, ResourceCost, ResourceType } from './content-model';

/** Maximum length of free-text fields kept in personal data (notes, reflections). */
export const MAX_FREE_TEXT_LENGTH = 20_000;
export const MAX_SHORT_TEXT_LENGTH = 300;

export const LEARNER_PROFILE_ID = 'primary' as const;

export interface WeeklyAvailability {
  hoursPerWeek: number;
  preferredSessionMinutes: number;
}

export interface LearnerProfile {
  id: typeof LEARNER_PROFILE_ID;
  goals: string[];
  /** Free description of the professional objective. */
  careerGoal: string;
  specialtyIds: string[];
  availability: WeeklyAvailability;
  activePathEnrollmentId: string | null;
  diagnosticCompletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A level the learner says they have. Append-only history. */
export interface CompetencyClaim {
  id: string;
  competencyId: string;
  level: CompetencyLevel;
  note: string;
  createdAt: Date;
}

/**
 * Kinds of learning evidence, from weakest to strongest:
 * - `resource-consulted`: content read or watched (never verifies a level).
 * - `self-declared`: knowledge the learner declares (never verifies a level).
 * - `assessment`: correct answer in an auto-graded diagnostic question.
 * - `exercise`: exercise completed and checked against its evaluation criteria.
 * - `project`: competency demonstrated in a project.
 */
export type EvidenceKind =
  'resource-consulted' | 'self-declared' | 'assessment' | 'exercise' | 'project';

export const EVIDENCE_KINDS: readonly EvidenceKind[] = [
  'resource-consulted',
  'self-declared',
  'assessment',
  'exercise',
  'project',
];

export type EvidenceSourceType = 'resource' | 'activity' | 'question' | 'project' | 'manual';

export interface Evidence {
  id: string;
  competencyId: string;
  kind: EvidenceKind;
  /** Level the evidence supports. */
  level: PositiveLevel;
  sourceType: EvidenceSourceType;
  sourceId: string | null;
  note: string;
  /** External proof such as a repository URL. */
  link: string | null;
  createdAt: Date;
  /** When set, this evidence replaces (corrects or withdraws) an older one. */
  supersedesId: string | null;
  /** True when this record withdraws the superseded evidence instead of replacing it. */
  withdrawn: boolean;
}

export type ResourceStatus = 'pending' | 'started' | 'completed';
export const RESOURCE_STATUSES: readonly ResourceStatus[] = ['pending', 'started', 'completed'];

export interface ResourceProgress {
  resourceId: string;
  status: ResourceStatus;
  note: string;
  startedAt: Date | null;
  completedAt: Date | null;
  updatedAt: Date;
}

/** Resource added by the learner; same shape as catalogue entries but personal. */
export interface CustomResource {
  id: string;
  title: string;
  description: string;
  url: string;
  provider: string;
  specialtyIds: string[];
  topics: string[];
  level: PositiveLevel;
  languages: string[];
  type: ResourceType;
  cost: ResourceCost;
  competencyIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

export type EnrollmentStatus = 'active' | 'paused' | 'completed';

export interface PathEnrollment {
  id: string;
  /** Catalogue path id, or null for a personalised path. */
  pathId: string | null;
  name: string;
  goal: string;
  /** Personalised targets; catalogue paths use the catalogue targets when empty. */
  customTargets: PathTarget[];
  status: EnrollmentStatus;
  startedAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}

export type AttemptStatus = 'started' | 'submitted' | 'completed';

export interface ActivityAttempt {
  id: string;
  activityId: string;
  status: AttemptStatus;
  /** Number of progressive hints revealed (0 = none). */
  hintsRevealed: number;
  /** Indexes of evaluation criteria the learner checked as met. */
  criteriaMet: number[];
  solutionViewed: boolean;
  answer: string;
  reflection: string;
  link: string | null;
  startedAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}

export type ProjectStatus = 'planned' | 'in-progress' | 'completed';
export const PROJECT_STATUSES: readonly ProjectStatus[] = ['planned', 'in-progress', 'completed'];

export interface PortfolioProject {
  id: string;
  /** Catalogue project activity, or null for a personal project. */
  activityId: string | null;
  title: string;
  description: string;
  status: ProjectStatus;
  technologies: string[];
  competencyIds: string[];
  repositoryUrl: string | null;
  resultUrl: string | null;
  reflection: string;
  startedAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}

export interface StudySession {
  id: string;
  startedAt: Date;
  durationMinutes: number;
  competencyIds: string[];
  resourceIds: string[];
  activityIds: string[];
  note: string;
}
