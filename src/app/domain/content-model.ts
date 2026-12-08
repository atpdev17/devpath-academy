import { CompetencyLevel, PositiveLevel } from './levels';

/** Version of the JSON content-package format understood by this build. */
export const CONTENT_FORMAT_VERSION = 1;

export type SpecialtyStatus = 'active' | 'planned';

export interface SpecialtyArea {
  id: string;
  name: string;
  description: string;
}

export interface Specialty {
  id: string;
  name: string;
  description: string;
  status: SpecialtyStatus;
  areas: SpecialtyArea[];
  /** Mandatory safety or ethics notes shown with the specialty. */
  notices: string[];
}

export interface CompetencyRequirement {
  competencyId: string;
  minLevel: PositiveLevel;
}

export interface Competency {
  /** Immutable identifier, e.g. `dev.typescript`. */
  id: string;
  name: string;
  description: string;
  specialtyId: string;
  areaId: string;
  /** Difficulty tier of the competency itself. */
  level: PositiveLevel;
  objectives: string[];
  requiredPrerequisites: CompetencyRequirement[];
  recommendedPrerequisites: CompetencyRequirement[];
  /** Observable criteria per level (1–4) specific to this competency. */
  levelCriteria: Partial<Record<PositiveLevel, string[]>>;
  /** Human-readable description of the evidence expected to consider it achieved. */
  evidenceRequired: string[];
  /** Criteria to consider the competency achieved at its target level. */
  masteryCriteria: string[];
  /** Days after which verified knowledge without new evidence should be reviewed. */
  reviewAfterDays: number;
}

export type ResourceType =
  | 'documentation'
  | 'course'
  | 'tutorial'
  | 'interactive-lab'
  | 'practice-platform'
  | 'ctf'
  | 'book'
  | 'video'
  | 'repository'
  | 'reference';

export const RESOURCE_TYPES: readonly ResourceType[] = [
  'documentation',
  'course',
  'tutorial',
  'interactive-lab',
  'practice-platform',
  'ctf',
  'book',
  'video',
  'repository',
  'reference',
];

export type ResourceCost = 'free' | 'freemium' | 'paid';
export const RESOURCE_COSTS: readonly ResourceCost[] = ['free', 'freemium', 'paid'];

export type ResourceAvailability = 'available' | 'unverified' | 'unavailable';
export const RESOURCE_AVAILABILITIES: readonly ResourceAvailability[] = [
  'available',
  'unverified',
  'unavailable',
];

export interface Resource {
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
  costNotes: string;
  prerequisites: string[];
  competencyIds: string[];
  /** ISO date (YYYY-MM-DD) of the last verification. */
  verifiedAt: string;
  availability: ResourceAvailability;
  limitations: string;
  verificationNotes: string;
}

export type ActivityKind = 'exercise' | 'project';

export interface Activity {
  id: string;
  kind: ActivityKind;
  title: string;
  statement: string;
  objective: string;
  competencyIds: string[];
  /** Level of evidence the activity provides when completed against its criteria. */
  level: PositiveLevel;
  prerequisites: CompetencyRequirement[];
  /** Ordered from the most general nudge to the most specific one. */
  hints: string[];
  evaluationCriteria: string[];
  /** Plain-text reference solution; never executable. */
  referenceSolution: string | null;
  /** What the learner must keep as proof of completion. */
  evidenceOfCompletion: string;
  estimatedMinutes: number;
  /** Projects only: useful portfolio outcome. */
  portfolioOutcome: string | null;
}

export type PathKind = 'general' | 'specialization' | 'career' | 'reinforcement';
export const PATH_KINDS: readonly PathKind[] = [
  'general',
  'specialization',
  'career',
  'reinforcement',
];

export interface PathTarget {
  competencyId: string;
  targetLevel: PositiveLevel;
  /** Recommended targets never block progress or completion. */
  required: boolean;
}

export interface LearningPath {
  id: string;
  kind: PathKind;
  name: string;
  goal: string;
  description: string;
  specialtyIds: string[];
  targets: PathTarget[];
  projectIds: string[];
  /** Requirements to start the path, informative only. */
  prerequisites: CompetencyRequirement[];
  completionCriteria: string[];
  estimatedHours: number;
}

export interface DiagnosticQuestion {
  id: string;
  competencyId: string;
  level: PositiveLevel;
  prompt: string;
  options: string[];
  correctOptionIndex: number;
  explanation: string;
}

export interface ContentPackage {
  formatVersion: typeof CONTENT_FORMAT_VERSION;
  id: string;
  /** Semantic version of the package content. */
  version: string;
  title: string;
  specialties: Specialty[];
  competencies: Competency[];
  resources: Resource[];
  activities: Activity[];
  paths: LearningPath[];
  diagnosticQuestions: DiagnosticQuestion[];
}

export interface ContentManifest {
  formatVersion: typeof CONTENT_FORMAT_VERSION;
  packages: Array<{ id: string; version: string; path: string }>;
}

/** Indexed, cross-validated view of all loaded packages. */
export interface ContentCatalog {
  packages: Array<{ id: string; version: string; title: string }>;
  specialties: Specialty[];
  competencies: Competency[];
  resources: Resource[];
  activities: Activity[];
  paths: LearningPath[];
  diagnosticQuestions: DiagnosticQuestion[];
  specialtyById: ReadonlyMap<string, Specialty>;
  competencyById: ReadonlyMap<string, Competency>;
  resourceById: ReadonlyMap<string, Resource>;
  activityById: ReadonlyMap<string, Activity>;
  pathById: ReadonlyMap<string, LearningPath>;
  resourcesByCompetency: ReadonlyMap<string, Resource[]>;
  activitiesByCompetency: ReadonlyMap<string, Activity[]>;
  questionsByCompetency: ReadonlyMap<string, DiagnosticQuestion[]>;
}

export type { CompetencyLevel, PositiveLevel };
