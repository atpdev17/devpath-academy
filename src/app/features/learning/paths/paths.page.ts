import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LearningPath, PATH_KINDS, PathTarget } from '../../../domain/content-model';
import { EnrollmentStatus } from '../../../domain/learner-model';
import { PositiveLevel } from '../../../domain/levels';
import { computeGaps, GapItem } from '../../../domain/path-engine';
import { LearningRepository } from '../../../platform/learning/learning.repository';
import { EnrollmentView, LearningService } from '../../../platform/learning/learning.service';
import {
  ENROLLMENT_STATUS_LABELS,
  levelLabel,
  PATH_KIND_LABELS,
  percent,
} from '../../../shared/labels';
import { IconComponent } from '../../../shared/ui/icon.component';
import { LearningStateComponent } from '../../../shared/ui/learning-state.component';

interface Selection {
  level: PositiveLevel;
  required: boolean;
}

@Component({
  selector: 'app-paths-page',
  imports: [FormsModule, RouterLink, LearningStateComponent, IconComponent],
  templateUrl: './paths.page.html',
  styleUrl: './paths.page.scss',
})
export class PathsPage {
  protected readonly learning = inject(LearningService);
  private readonly repository = inject(LearningRepository);

  protected readonly statusLabels = ENROLLMENT_STATUS_LABELS;
  protected readonly kindLabels = PATH_KIND_LABELS;
  protected readonly levelLabel = levelLabel;
  protected readonly percent = percent;
  protected readonly levels: PositiveLevel[] = [1, 2, 3, 4];

  protected readonly specialtyFilter = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');

  // Personalised path form
  protected readonly formName = signal('');
  protected readonly formGoal = signal('');
  protected readonly formSpecialty = signal('');
  protected readonly selection = signal<Record<string, Selection>>({});
  protected readonly formError = signal('');

  protected readonly enrolledPathIds = computed(
    () =>
      new Set(
        this.learning
          .enrollments()
          .map((view) => view.enrollment.pathId)
          .filter((id): id is string => id !== null),
      ),
  );

  protected readonly groups = computed(() => {
    const catalog = this.learning.catalog();
    const specialty = this.specialtyFilter();
    if (!catalog) {
      return [];
    }
    return PATH_KINDS.map((kind) => ({
      kind,
      paths: catalog.paths.filter(
        (path) => path.kind === kind && (!specialty || path.specialtyIds.includes(specialty)),
      ),
    })).filter((group) => group.paths.length > 0);
  });

  protected readonly gapsByEnrollment = computed(() => {
    const catalog = this.learning.catalog();
    const result = new Map<string, GapItem[]>();
    if (!catalog) {
      return result;
    }
    for (const view of this.learning.enrollments()) {
      if (view.enrollment.pathId === null) {
        result.set(
          view.enrollment.id,
          computeGaps(view.targets, this.learning.statuses(), catalog),
        );
      }
    }
    return result;
  });

  protected readonly formCompetencies = computed(() => {
    const catalog = this.learning.catalog();
    const specialty = this.formSpecialty();
    return (catalog?.competencies ?? []).filter(
      (competency) => !specialty || competency.specialtyId === specialty,
    );
  });

  protected competencyName(id: string): string {
    return this.learning.catalog()?.competencyById.get(id)?.name ?? id;
  }

  protected requiredCount(path: LearningPath): number {
    return path.targets.filter((target) => target.required).length;
  }

  protected recommendedCount(path: LearningPath): number {
    return path.targets.filter((target) => !target.required).length;
  }

  protected isActive(view: EnrollmentView): boolean {
    return this.learning.activeEnrollment()?.enrollment.id === view.enrollment.id;
  }

  protected gapsOf(view: EnrollmentView): GapItem[] {
    return this.gapsByEnrollment().get(view.enrollment.id) ?? [];
  }

  protected selected(id: string): Selection | undefined {
    return this.selection()[id];
  }

  protected toggle(id: string, checked: boolean): void {
    this.selection.update((current) => {
      const next = { ...current };
      if (checked) {
        next[id] = { level: 2, required: true };
      } else {
        delete next[id];
      }
      return next;
    });
  }

  protected setLevel(id: string, value: string): void {
    this.selection.update((current) =>
      current[id]
        ? { ...current, [id]: { ...current[id], level: Number(value) as PositiveLevel } }
        : current,
    );
  }

  protected setRequired(id: string, value: string): void {
    this.selection.update((current) =>
      current[id]
        ? { ...current, [id]: { ...current[id], required: value === 'required' } }
        : current,
    );
  }

  protected async run(action: () => Promise<unknown>, message: string): Promise<boolean> {
    this.saving.set(true);
    this.error.set('');
    this.success.set('');
    try {
      await action();
      this.success.set(message);
      return true;
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No s’ha pogut desar el canvi.');
      return false;
    } finally {
      this.saving.set(false);
    }
  }

  protected activate(view: EnrollmentView): Promise<boolean> {
    return this.run(
      () => this.repository.setActiveEnrollment(view.enrollment.id),
      `«${view.enrollment.name}» és ara l’itinerari actiu.`,
    );
  }

  protected setStatus(view: EnrollmentView, status: EnrollmentStatus): Promise<boolean> {
    return this.run(
      () => this.repository.setEnrollmentStatus(view.enrollment.id, status),
      `Estat de «${view.enrollment.name}»: ${ENROLLMENT_STATUS_LABELS[status].toLowerCase()}.`,
    );
  }

  protected createReinforcement(): Promise<boolean> {
    const targets = this.learning.reinforcementTargets();
    return this.run(
      () =>
        this.repository.enroll({
          pathId: null,
          name: 'Reforç',
          goal: 'Repassar competències pendents de revisió o amb nivell declarat superior al verificat.',
          customTargets: targets,
          activate: true,
        }),
      'S’ha creat l’itinerari de reforç i s’ha activat.',
    );
  }

  protected async createCustom(): Promise<void> {
    this.formError.set('');
    const name = this.formName().trim();
    const customTargets: PathTarget[] = Object.entries(this.selection()).map(
      ([competencyId, value]) => ({
        competencyId,
        targetLevel: value.level,
        required: value.required,
      }),
    );
    if (!name) {
      this.formError.set('Indica un nom per a l’itinerari.');
      return;
    }
    if (customTargets.length === 0) {
      this.formError.set('Selecciona almenys una competència com a objectiu.');
      return;
    }
    const ok = await this.run(
      () =>
        this.repository.enroll({
          pathId: null,
          name,
          goal: this.formGoal().trim(),
          customTargets,
          activate: true,
        }),
      `S’ha creat l’itinerari «${name}» i s’ha activat.`,
    );
    if (ok) {
      this.formName.set('');
      this.formGoal.set('');
      this.selection.set({});
    }
  }
}
