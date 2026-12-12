import { computed, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { computeAllStatuses, CompetencyStatus, emptyStatus } from '../../domain/competency-status';
import { ContentCatalog, LearningPath, PathTarget, Resource } from '../../domain/content-model';
import { CustomResource, PathEnrollment } from '../../domain/learner-model';
import {
  buildReinforcementTargets,
  computeGaps,
  computePathProgress,
  GapItem,
  PathProgress,
  Recommendation,
  recommendNextSteps,
} from '../../domain/path-engine';
import { ContentCatalogService } from './content-catalog.service';
import { EMPTY_SNAPSHOT, LearnerSnapshot, LearningRepository } from './learning.repository';

export interface ResourceView extends Resource {
  custom: boolean;
}

export interface EnrollmentView {
  enrollment: PathEnrollment;
  path: LearningPath | null;
  targets: PathTarget[];
  progress: PathProgress;
}

function customToResource(resource: CustomResource): ResourceView {
  return {
    id: resource.id,
    title: resource.title,
    description: resource.description,
    url: resource.url,
    provider: resource.provider || 'Recurs personal',
    specialtyIds: resource.specialtyIds,
    topics: resource.topics,
    level: resource.level,
    languages: resource.languages,
    type: resource.type,
    cost: resource.cost,
    costNotes: '',
    prerequisites: [],
    competencyIds: resource.competencyIds,
    verifiedAt: resource.updatedAt.toISOString().slice(0, 10),
    availability: 'unverified',
    limitations: 'Recurs afegit per tu: DevPath Academy no l’ha verificat.',
    verificationNotes: '',
    custom: true,
  };
}

/** Read model of the learner's progress, derived with signals from catalogue and personal data. */
@Injectable({ providedIn: 'root' })
export class LearningService {
  private readonly content = inject(ContentCatalogService);
  private readonly repository = inject(LearningRepository);

  readonly snapshotState = toSignal(
    this.repository.observeSnapshot().pipe(catchError(() => of<LearnerSnapshot | null>(null))),
    { initialValue: undefined },
  );

  /** False until both the content and the personal data have been read once. */
  readonly ready = computed(
    () => this.content.state().status === 'ready' && this.snapshotState() !== undefined,
  );
  readonly catalogState = this.content.state;
  readonly catalog = computed<ContentCatalog | null>(() => {
    const state = this.content.state();
    return state.status === 'ready' ? state.catalog : null;
  });
  readonly snapshot = computed<LearnerSnapshot>(() => this.snapshotState() ?? EMPTY_SNAPSHOT);
  readonly storageError = computed(() => this.snapshotState() === null);

  readonly statuses = computed<ReadonlyMap<string, CompetencyStatus>>(() => {
    const catalog = this.catalog();
    if (!catalog) {
      return new Map();
    }
    const snapshot = this.snapshot();
    return computeAllStatuses(catalog, snapshot.claims, snapshot.evidence, new Date());
  });

  readonly resources = computed<ResourceView[]>(() => [
    ...(this.catalog()?.resources ?? []).map((resource) => ({ ...resource, custom: false })),
    ...this.snapshot().customResources.map(customToResource),
  ]);

  readonly enrollments = computed<EnrollmentView[]>(() =>
    this.snapshot().enrollments.map((enrollment) => this.describeEnrollment(enrollment)),
  );

  readonly activeEnrollment = computed<EnrollmentView | null>(() => {
    const activeId = this.snapshot().profile?.activePathEnrollmentId;
    return this.enrollments().find((view) => view.enrollment.id === activeId) ?? null;
  });

  readonly activeGaps = computed<GapItem[]>(() => {
    const active = this.activeEnrollment();
    const catalog = this.catalog();
    return active && catalog ? computeGaps(active.targets, this.statuses(), catalog) : [];
  });

  readonly recommendations = computed<Recommendation[]>(() => {
    const catalog = this.catalog();
    if (!catalog) {
      return [];
    }
    const snapshot = this.snapshot();
    const recommendations = recommendNextSteps(this.activeGaps(), this.statuses(), catalog, {
      attempts: snapshot.attempts,
      resourceProgress: snapshot.resourceProgress,
    });
    if (!snapshot.profile?.diagnosticCompletedAt) {
      recommendations.unshift({
        kind: 'diagnostic',
        competencyId: null,
        itemId: null,
        reason: 'Fes el diagnòstic inicial per no repetir el que ja domines.',
      });
    }
    return recommendations;
  });

  readonly reinforcementTargets = computed<PathTarget[]>(() =>
    buildReinforcementTargets(this.statuses()),
  );

  reloadCatalog(): Promise<ContentCatalog | null> {
    return this.content.reload();
  }

  statusOf(competencyId: string): CompetencyStatus {
    return this.statuses().get(competencyId) ?? emptyStatus(competencyId);
  }

  targetsFor(path: LearningPath | null, enrollment: PathEnrollment): PathTarget[] {
    return enrollment.customTargets.length > 0 ? enrollment.customTargets : (path?.targets ?? []);
  }

  pathProgress(targets: readonly PathTarget[]): PathProgress {
    return computePathProgress(targets, this.statuses());
  }

  private describeEnrollment(enrollment: PathEnrollment): EnrollmentView {
    const path = enrollment.pathId
      ? (this.catalog()?.pathById.get(enrollment.pathId) ?? null)
      : null;
    const targets = this.targetsFor(path, enrollment);
    return { enrollment, path, targets, progress: computePathProgress(targets, this.statuses()) };
  }
}
