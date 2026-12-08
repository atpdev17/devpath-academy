import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CompetencyRequirement, PathTarget } from '../../../domain/content-model';
import { EnrollmentStatus } from '../../../domain/learner-model';
import { computeGaps, recommendNextSteps } from '../../../domain/path-engine';
import { LearningRepository } from '../../../platform/learning/learning.repository';
import { LearningService } from '../../../platform/learning/learning.service';
import {
  ENROLLMENT_STATUS_LABELS,
  levelLabel,
  PATH_KIND_LABELS,
  percent,
} from '../../../shared/labels';
import { LearningStateComponent } from '../../../shared/ui/learning-state.component';

@Component({
  selector: 'app-path-detail-page',
  imports: [RouterLink, LearningStateComponent],
  templateUrl: './path-detail.page.html',
  styles: `
    .table-wrap {
      overflow-x: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 0.5rem;
      border-bottom: 1px solid var(--border);
      text-align: left;
      vertical-align: top;
    }
  `,
})
export class PathDetailPage {
  protected readonly learning = inject(LearningService);
  private readonly repository = inject(LearningRepository);

  readonly pathId = input.required<string>();

  protected readonly statusLabels = ENROLLMENT_STATUS_LABELS;
  protected readonly kindLabels = PATH_KIND_LABELS;
  protected readonly levelLabel = levelLabel;
  protected readonly percent = percent;

  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');

  protected readonly path = computed(
    () => this.learning.catalog()?.pathById.get(this.pathId()) ?? null,
  );

  protected readonly enrollment = computed(
    () =>
      this.learning.enrollments().find((view) => view.enrollment.pathId === this.pathId()) ?? null,
  );

  protected readonly isActive = computed(() => {
    const enrollment = this.enrollment();
    return (
      !!enrollment && this.learning.activeEnrollment()?.enrollment.id === enrollment.enrollment.id
    );
  });

  protected readonly targets = computed<PathTarget[]>(() => {
    const enrollment = this.enrollment();
    return enrollment ? enrollment.targets : (this.path()?.targets ?? []);
  });

  protected readonly progress = computed(() => this.learning.pathProgress(this.targets()));

  protected readonly gaps = computed(() => {
    const catalog = this.learning.catalog();
    return catalog ? computeGaps(this.targets(), this.learning.statuses(), catalog) : [];
  });

  protected readonly unlockedGaps = computed(() => this.gaps().filter((gap) => gap.unlocked));
  protected readonly lockedGaps = computed(() => this.gaps().filter((gap) => !gap.unlocked));

  protected readonly steps = computed(() => {
    const catalog = this.learning.catalog();
    if (!catalog) {
      return [];
    }
    const snapshot = this.learning.snapshot();
    return recommendNextSteps(this.gaps(), this.learning.statuses(), catalog, {
      attempts: snapshot.attempts,
      resourceProgress: snapshot.resourceProgress,
    });
  });

  protected readonly projects = computed(() => {
    const catalog = this.learning.catalog();
    return (this.path()?.projectIds ?? []).map((id) => ({
      id,
      activity: catalog?.activityById.get(id) ?? null,
    }));
  });

  protected readonly specialtyNames = computed(() => {
    const catalog = this.learning.catalog();
    return (this.path()?.specialtyIds ?? []).map(
      (id) => catalog?.specialtyById.get(id)?.name ?? id,
    );
  });

  protected competencyName(id: string): string {
    return this.learning.catalog()?.competencyById.get(id)?.name ?? id;
  }

  protected resourceOf(id: string | null) {
    return id ? (this.learning.catalog()?.resourceById.get(id) ?? null) : null;
  }

  protected isAchieved(target: PathTarget): boolean {
    return this.learning.statusOf(target.competencyId).verifiedLevel >= target.targetLevel;
  }

  protected isMet(requirement: CompetencyRequirement): boolean {
    return this.learning.statusOf(requirement.competencyId).effectiveLevel >= requirement.minLevel;
  }

  protected async run(action: () => Promise<unknown>, message: string): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    this.success.set('');
    try {
      await action();
      this.success.set(message);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No s’ha pogut desar el canvi.');
    } finally {
      this.saving.set(false);
    }
  }

  protected enroll(): Promise<void> {
    const path = this.path();
    if (!path) {
      return Promise.resolve();
    }
    return this.run(
      () =>
        this.repository.enroll({
          pathId: path.id,
          name: path.name,
          goal: path.goal,
          customTargets: [],
          activate: true,
        }),
      'T’has inscrit a l’itinerari i s’ha activat.',
    );
  }

  protected activate(): Promise<void> {
    const enrollment = this.enrollment();
    return enrollment
      ? this.run(
          () => this.repository.setActiveEnrollment(enrollment.enrollment.id),
          'L’itinerari és ara l’actiu.',
        )
      : Promise.resolve();
  }

  protected setStatus(status: EnrollmentStatus): Promise<void> {
    const enrollment = this.enrollment();
    return enrollment
      ? this.run(
          () => this.repository.setEnrollmentStatus(enrollment.enrollment.id, status),
          `Estat de l’itinerari: ${ENROLLMENT_STATUS_LABELS[status].toLowerCase()}.`,
        )
      : Promise.resolve();
  }
}
