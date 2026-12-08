import { Competency, ContentCatalog } from './content-model';
import { CompetencyClaim, Evidence, EvidenceKind } from './learner-model';
import { CompetencyLevel, PositiveLevel } from './levels';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Weight of each verifying evidence kind. Consulted or declared knowledge weighs nothing. */
export const EVIDENCE_WEIGHTS: Readonly<Record<EvidenceKind, number>> = {
  'resource-consulted': 0,
  'self-declared': 0,
  assessment: 1,
  exercise: 2,
  project: 3,
};

/**
 * Rules to consider a level verified, using non-superseded evidence whose level is at least
 * the evaluated level:
 * - Levels 1–2: total weight ≥ 2 (two correct diagnostic answers, or one exercise or project).
 * - Level 3: total weight ≥ 4 including at least one exercise or project.
 * - Level 4: total weight ≥ 6 including at least one project.
 */
export const VERIFICATION_RULES: Readonly<
  Record<PositiveLevel, { minWeight: number; requiresOneOf: EvidenceKind[] }>
> = {
  1: { minWeight: 2, requiresOneOf: [] },
  2: { minWeight: 2, requiresOneOf: [] },
  3: { minWeight: 4, requiresOneOf: ['exercise', 'project'] },
  4: { minWeight: 6, requiresOneOf: ['project'] },
};

export interface CompetencyStatus {
  competencyId: string;
  declaredLevel: CompetencyLevel;
  verifiedLevel: CompetencyLevel;
  /** Level used to unlock prerequisites: the declared level counts so learners are not blocked. */
  effectiveLevel: CompetencyLevel;
  consultedResources: number;
  completedExercises: number;
  demonstratedInProject: boolean;
  lastVerifyingEvidenceAt: Date | null;
  needsReview: boolean;
  /** Declared level higher than what evidence supports. */
  declaredAboveVerified: boolean;
}

/** Removes evidence that has been superseded or withdrawn, keeping the full history intact. */
export function activeEvidence(evidence: readonly Evidence[]): Evidence[] {
  const superseded = new Set(
    evidence.map((item) => item.supersedesId).filter((id): id is string => id !== null),
  );
  return evidence.filter((item) => !superseded.has(item.id) && !item.withdrawn);
}

export function computeVerifiedLevel(evidence: readonly Evidence[]): CompetencyLevel {
  const verifying = activeEvidence(evidence).filter((item) => EVIDENCE_WEIGHTS[item.kind] > 0);
  let verified: CompetencyLevel = 0;
  for (const level of [1, 2, 3, 4] as const) {
    const supporting = verifying.filter((item) => item.level >= level);
    const weight = supporting.reduce((total, item) => total + EVIDENCE_WEIGHTS[item.kind], 0);
    const rule = VERIFICATION_RULES[level];
    const hasRequiredKind =
      rule.requiresOneOf.length === 0 ||
      supporting.some((item) => rule.requiresOneOf.includes(item.kind));
    if (weight >= rule.minWeight && hasRequiredKind) {
      verified = level;
    } else {
      break;
    }
  }
  return verified;
}

export function latestClaimLevel(claims: readonly CompetencyClaim[]): CompetencyLevel {
  let latest: CompetencyClaim | undefined;
  for (const claim of claims) {
    if (!latest || claim.createdAt.getTime() >= latest.createdAt.getTime()) {
      latest = claim;
    }
  }
  return latest?.level ?? 0;
}

export function computeCompetencyStatus(
  competency: Competency,
  claims: readonly CompetencyClaim[],
  evidence: readonly Evidence[],
  now: Date,
): CompetencyStatus {
  const own = activeEvidence(evidence.filter((item) => item.competencyId === competency.id));
  const ownClaims = claims.filter((claim) => claim.competencyId === competency.id);
  const declaredLevel = latestClaimLevel(ownClaims);
  const verifiedLevel = computeVerifiedLevel(own);
  const verifying = own.filter((item) => EVIDENCE_WEIGHTS[item.kind] > 0);
  const lastVerifyingEvidenceAt = verifying.reduce<Date | null>(
    (latest, item) => (latest === null || item.createdAt > latest ? item.createdAt : latest),
    null,
  );
  const needsReview =
    verifiedLevel > 0 &&
    lastVerifyingEvidenceAt !== null &&
    now.getTime() - lastVerifyingEvidenceAt.getTime() > competency.reviewAfterDays * DAY_MS;

  return {
    competencyId: competency.id,
    declaredLevel,
    verifiedLevel,
    effectiveLevel: Math.max(declaredLevel, verifiedLevel) as CompetencyLevel,
    consultedResources: new Set(
      own.filter((item) => item.kind === 'resource-consulted').map((item) => item.sourceId),
    ).size,
    completedExercises: new Set(
      own.filter((item) => item.kind === 'exercise').map((item) => item.sourceId),
    ).size,
    demonstratedInProject: own.some((item) => item.kind === 'project'),
    lastVerifyingEvidenceAt,
    needsReview,
    declaredAboveVerified: declaredLevel > verifiedLevel,
  };
}

export function computeAllStatuses(
  catalog: Pick<ContentCatalog, 'competencies'>,
  claims: readonly CompetencyClaim[],
  evidence: readonly Evidence[],
  now: Date,
): Map<string, CompetencyStatus> {
  const claimsByCompetency = groupBy(claims, (claim) => claim.competencyId);
  const evidenceByCompetency = groupBy(evidence, (item) => item.competencyId);
  return new Map(
    catalog.competencies.map((competency) => [
      competency.id,
      computeCompetencyStatus(
        competency,
        claimsByCompetency.get(competency.id) ?? [],
        evidenceByCompetency.get(competency.id) ?? [],
        now,
      ),
    ]),
  );
}

export function emptyStatus(competencyId: string): CompetencyStatus {
  return {
    competencyId,
    declaredLevel: 0,
    verifiedLevel: 0,
    effectiveLevel: 0,
    consultedResources: 0,
    completedExercises: 0,
    demonstratedInProject: false,
    lastVerifyingEvidenceAt: null,
    needsReview: false,
    declaredAboveVerified: false,
  };
}

export function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) {
      group.push(item);
    } else {
      groups.set(key(item), [item]);
    }
  }
  return groups;
}
