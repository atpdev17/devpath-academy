import { CompetencyStatus, emptyStatus } from './competency-status';
import {
  Activity,
  Competency,
  CompetencyRequirement,
  ContentCatalog,
  PathTarget,
  Resource,
} from './content-model';
import { ActivityAttempt, ResourceProgress } from './learner-model';
import { CompetencyLevel, PositiveLevel } from './levels';

export interface GapItem {
  competencyId: string;
  currentLevel: CompetencyLevel;
  targetLevel: PositiveLevel;
  required: boolean;
  /** Added because another target requires it, not because the path lists it. */
  viaPrerequisite: boolean;
  /** Required prerequisites not yet reached (declared or verified). */
  missingRequired: CompetencyRequirement[];
  /** Recommended prerequisites not yet reached: shown as advice, never blocking. */
  missingRecommended: CompetencyRequirement[];
  unlocked: boolean;
}

export interface PathProgress {
  requiredTotal: number;
  requiredAchieved: number;
  recommendedTotal: number;
  recommendedAchieved: number;
  /** 0..1, weighted by verified levels over required targets (or all when none required). */
  ratio: number;
  completed: boolean;
}

export type RecommendationKind = 'diagnostic' | 'review' | 'activity' | 'resource' | 'project';

export interface Recommendation {
  kind: RecommendationKind;
  competencyId: string | null;
  itemId: string | null;
  reason: string;
}

export interface LearnerActivityState {
  attempts: readonly ActivityAttempt[];
  resourceProgress: readonly ResourceProgress[];
}

function statusOf(statuses: ReadonlyMap<string, CompetencyStatus>, id: string): CompetencyStatus {
  return statuses.get(id) ?? emptyStatus(id);
}

/** Returns competency ids that take part in a required-prerequisite cycle. */
export function findPrerequisiteCycles(competencies: readonly Competency[]): string[][] {
  const byId = new Map(competencies.map((competency) => [competency.id, competency]));
  const state = new Map<string, 'visiting' | 'done'>();
  const cycles: string[][] = [];
  const stack: string[] = [];

  const visit = (id: string): void => {
    if (state.get(id) === 'done') {
      return;
    }
    if (state.get(id) === 'visiting') {
      cycles.push([...stack.slice(stack.indexOf(id)), id]);
      return;
    }
    state.set(id, 'visiting');
    stack.push(id);
    for (const requirement of byId.get(id)?.requiredPrerequisites ?? []) {
      if (byId.has(requirement.competencyId)) {
        visit(requirement.competencyId);
      }
    }
    stack.pop();
    state.set(id, 'done');
  };

  for (const competency of competencies) {
    visit(competency.id);
  }
  return cycles;
}

/**
 * Expands targets with unmet required prerequisites (transitively) and returns the
 * competencies still to learn, ordered so that prerequisites come first.
 */
export function computeGaps(
  targets: readonly PathTarget[],
  statuses: ReadonlyMap<string, CompetencyStatus>,
  catalog: Pick<ContentCatalog, 'competencyById'>,
): GapItem[] {
  const wanted = new Map<string, { target: PositiveLevel; required: boolean; via: boolean }>();
  const add = (id: string, target: PositiveLevel, required: boolean, via: boolean): void => {
    const existing = wanted.get(id);
    if (!existing) {
      wanted.set(id, { target, required, via });
      return;
    }
    existing.target = Math.max(existing.target, target) as PositiveLevel;
    existing.required ||= required;
    existing.via &&= via;
  };

  for (const target of targets) {
    add(target.competencyId, target.targetLevel, target.required, false);
  }

  // Add unmet required prerequisites of required targets, transitively.
  const queue = [...wanted.entries()].filter(([, value]) => value.required).map(([id]) => id);
  const expanded = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift() as string;
    if (expanded.has(id)) {
      continue;
    }
    expanded.add(id);
    for (const requirement of catalog.competencyById.get(id)?.requiredPrerequisites ?? []) {
      if (statusOf(statuses, requirement.competencyId).effectiveLevel < requirement.minLevel) {
        add(requirement.competencyId, requirement.minLevel, true, true);
        queue.push(requirement.competencyId);
      }
    }
  }

  const gaps: GapItem[] = [];
  for (const [id, value] of wanted) {
    const status = statusOf(statuses, id);
    if (status.verifiedLevel >= value.target) {
      continue;
    }
    const competency = catalog.competencyById.get(id);
    const missing = (requirements: readonly CompetencyRequirement[]): CompetencyRequirement[] =>
      requirements.filter(
        (requirement) =>
          statusOf(statuses, requirement.competencyId).effectiveLevel < requirement.minLevel,
      );
    const missingRequired = missing(competency?.requiredPrerequisites ?? []);
    gaps.push({
      competencyId: id,
      currentLevel: status.verifiedLevel,
      targetLevel: value.target,
      required: value.required,
      viaPrerequisite: value.via,
      missingRequired,
      missingRecommended: missing(competency?.recommendedPrerequisites ?? []),
      unlocked: missingRequired.length === 0,
    });
  }

  return orderByPrerequisites(gaps, catalog);
}

function orderByPrerequisites(
  gaps: GapItem[],
  catalog: Pick<ContentCatalog, 'competencyById'>,
): GapItem[] {
  const ids = new Set(gaps.map((gap) => gap.competencyId));
  const depth = new Map<string, number>();
  const depthOf = (id: string, seen: Set<string>): number => {
    const cached = depth.get(id);
    if (cached !== undefined) {
      return cached;
    }
    if (seen.has(id)) {
      return 0;
    }
    seen.add(id);
    const requirements = catalog.competencyById.get(id)?.requiredPrerequisites ?? [];
    const value = requirements
      .filter((requirement) => ids.has(requirement.competencyId))
      .reduce((max, requirement) => Math.max(max, depthOf(requirement.competencyId, seen) + 1), 0);
    depth.set(id, value);
    return value;
  };
  const level = (id: string): number => catalog.competencyById.get(id)?.level ?? 0;
  return [...gaps].sort(
    (a, b) =>
      depthOf(a.competencyId, new Set()) - depthOf(b.competencyId, new Set()) ||
      Number(b.required) - Number(a.required) ||
      level(a.competencyId) - level(b.competencyId) ||
      a.competencyId.localeCompare(b.competencyId),
  );
}

export function computePathProgress(
  targets: readonly PathTarget[],
  statuses: ReadonlyMap<string, CompetencyStatus>,
): PathProgress {
  const required = targets.filter((target) => target.required);
  const recommended = targets.filter((target) => !target.required);
  const achieved = (target: PathTarget): boolean =>
    statusOf(statuses, target.competencyId).verifiedLevel >= target.targetLevel;
  const basis = required.length > 0 ? required : recommended;
  const totalLevels = basis.reduce((total, target) => total + target.targetLevel, 0);
  const reachedLevels = basis.reduce(
    (total, target) =>
      total + Math.min(statusOf(statuses, target.competencyId).verifiedLevel, target.targetLevel),
    0,
  );
  const requiredAchieved = required.filter(achieved).length;
  return {
    requiredTotal: required.length,
    requiredAchieved,
    recommendedTotal: recommended.length,
    recommendedAchieved: recommended.filter(achieved).length,
    ratio: totalLevels === 0 ? 0 : reachedLevels / totalLevels,
    completed: basis.length > 0 && basis.every(achieved),
  };
}

/**
 * Suggests the next steps. Practice is preferred over consumption: first an exercise at the
 * next level, then a resource, and projects once the basics are verified. Competencies whose
 * verified knowledge is getting old are suggested for review.
 */
export function recommendNextSteps(
  gaps: readonly GapItem[],
  statuses: ReadonlyMap<string, CompetencyStatus>,
  catalog: Pick<
    ContentCatalog,
    'activitiesByCompetency' | 'resourcesByCompetency' | 'competencyById' | 'questionsByCompetency'
  >,
  state: LearnerActivityState,
  limit = 5,
): Recommendation[] {
  const completedActivities = new Set(
    state.attempts.filter((attempt) => attempt.status === 'completed').map((a) => a.activityId),
  );
  const completedResources = new Set(
    state.resourceProgress
      .filter((progress) => progress.status === 'completed')
      .map((progress) => progress.resourceId),
  );
  const recommendations: Recommendation[] = [];
  const seenItems = new Set<string>();
  const push = (recommendation: Recommendation): void => {
    const key = `${recommendation.kind}:${recommendation.itemId ?? recommendation.competencyId}`;
    if (!seenItems.has(key) && recommendations.length < limit) {
      seenItems.add(key);
      recommendations.push(recommendation);
    }
  };

  for (const status of statuses.values()) {
    if (status.needsReview) {
      push({
        kind: 'review',
        competencyId: status.competencyId,
        itemId: null,
        reason: 'Fa temps que no hi aportes evidències: convé repassar-la.',
      });
    }
  }

  for (const gap of gaps) {
    if (!gap.unlocked) {
      continue;
    }
    const nextLevel = Math.min(gap.currentLevel + 1, gap.targetLevel) as PositiveLevel;
    const status = statusOf(statuses, gap.competencyId);
    const name = catalog.competencyById.get(gap.competencyId)?.name ?? gap.competencyId;

    if (status.declaredLevel > status.verifiedLevel && status.verifiedLevel === 0) {
      const questions = catalog.questionsByCompetency.get(gap.competencyId) ?? [];
      if (questions.length > 0) {
        push({
          kind: 'diagnostic',
          competencyId: gap.competencyId,
          itemId: null,
          reason: `Has declarat coneixements de ${name}: verifica’ls amb el diagnòstic i evita repetir continguts.`,
        });
        continue;
      }
    }

    const activity = pickActivity(
      catalog.activitiesByCompetency.get(gap.competencyId) ?? [],
      nextLevel,
      completedActivities,
    );
    if (activity) {
      push({
        kind: activity.kind === 'project' ? 'project' : 'activity',
        competencyId: gap.competencyId,
        itemId: activity.id,
        reason: `Practica ${name} per arribar al nivell ${nextLevel}.`,
      });
      continue;
    }
    const resource = pickResource(
      catalog.resourcesByCompetency.get(gap.competencyId) ?? [],
      nextLevel,
      completedResources,
    );
    if (resource) {
      push({
        kind: 'resource',
        competencyId: gap.competencyId,
        itemId: resource.id,
        reason: `Recurs per avançar en ${name} (nivell ${nextLevel}).`,
      });
    }
  }
  return recommendations;
}

function pickActivity(
  activities: readonly Activity[],
  level: PositiveLevel,
  completed: ReadonlySet<string>,
): Activity | undefined {
  return [...activities]
    .filter((activity) => !completed.has(activity.id) && activity.level <= level + 1)
    .sort(
      (a, b) =>
        Math.abs(a.level - level) - Math.abs(b.level - level) ||
        Number(a.kind === 'project') - Number(b.kind === 'project') ||
        a.id.localeCompare(b.id),
    )[0];
}

function pickResource(
  resources: readonly Resource[],
  level: PositiveLevel,
  completed: ReadonlySet<string>,
): Resource | undefined {
  const costRank = { free: 0, freemium: 1, paid: 2 } as const;
  return [...resources]
    .filter(
      (resource) =>
        !completed.has(resource.id) &&
        resource.availability !== 'unavailable' &&
        resource.level <= level + 1,
    )
    .sort(
      (a, b) =>
        Math.abs(a.level - level) - Math.abs(b.level - level) ||
        costRank[a.cost] - costRank[b.cost] ||
        a.id.localeCompare(b.id),
    )[0];
}

/**
 * Builds a reinforcement path from competencies that need review or whose declared level is
 * not backed by evidence.
 */
export function buildReinforcementTargets(
  statuses: ReadonlyMap<string, CompetencyStatus>,
): PathTarget[] {
  const targets: PathTarget[] = [];
  for (const status of statuses.values()) {
    if (status.needsReview && status.verifiedLevel > 0) {
      targets.push({
        competencyId: status.competencyId,
        targetLevel: status.verifiedLevel as PositiveLevel,
        required: true,
      });
    } else if (status.declaredAboveVerified && status.declaredLevel > 0) {
      targets.push({
        competencyId: status.competencyId,
        targetLevel: status.declaredLevel as PositiveLevel,
        required: true,
      });
    }
  }
  return targets.sort((a, b) => a.competencyId.localeCompare(b.competencyId));
}
