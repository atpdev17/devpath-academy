import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CompetencyRequirement } from '../../../domain/content-model';
import { Evidence } from '../../../domain/learner-model';
import {
  CompetencyLevel,
  COMPETENCY_LEVELS,
  LEVEL_DEFINITIONS,
  PositiveLevel,
} from '../../../domain/levels';
import { LearningRepository } from '../../../platform/learning/learning.repository';
import { LearningService } from '../../../platform/learning/learning.service';
import { COST_LABELS, EVIDENCE_LABELS, levelLabel, TYPE_LABELS } from '../../../shared/labels';
import { LearningStateComponent } from '../../../shared/ui/learning-state.component';
import { LevelMeterComponent } from '../../../shared/ui/level-meter.component';

@Component({
  selector: 'app-competency-detail-page',
  imports: [DatePipe, FormsModule, RouterLink, LearningStateComponent, LevelMeterComponent],
  templateUrl: './competency-detail.page.html',
  styleUrl: './competency-detail.page.scss',
})
export class CompetencyDetailPage {
  readonly competencyId = input.required<string>();

  protected readonly learning = inject(LearningService);
  private readonly repository = inject(LearningRepository);

  protected readonly levels = COMPETENCY_LEVELS;
  protected readonly levelDefinitions = LEVEL_DEFINITIONS;
  protected readonly label = levelLabel;
  protected readonly evidenceLabels = EVIDENCE_LABELS;
  protected readonly costLabels = COST_LABELS;
  protected readonly typeLabels = TYPE_LABELS;
  protected readonly criteriaLevels: readonly PositiveLevel[] = [1, 2, 3, 4];

  protected readonly declareLevelValue = signal<CompetencyLevel>(0);
  protected readonly declareNote = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');

  protected readonly competency = computed(
    () => this.learning.catalog()?.competencyById.get(this.competencyId()) ?? null,
  );
  protected readonly status = computed(() => this.learning.statusOf(this.competencyId()));
  protected readonly specialty = computed(() => {
    const competency = this.competency();
    return competency
      ? (this.learning.catalog()?.specialtyById.get(competency.specialtyId) ?? null)
      : null;
  });
  protected readonly area = computed(() => {
    const competency = this.competency();
    return this.specialty()?.areas.find((item) => item.id === competency?.areaId) ?? null;
  });

  protected readonly requiredPrerequisites = computed(() =>
    this.describeRequirements(this.competency()?.requiredPrerequisites ?? []),
  );
  protected readonly recommendedPrerequisites = computed(() =>
    this.describeRequirements(this.competency()?.recommendedPrerequisites ?? []),
  );

  protected readonly history = computed(() => {
    const own = this.learning
      .snapshot()
      .evidence.filter((item) => item.competencyId === this.competencyId())
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const byId = new Map(own.map((item) => [item.id, item]));
    const supersededBy = new Map<string, Evidence>();
    for (const item of own) {
      if (item.supersedesId) {
        supersededBy.set(item.supersedesId, item);
      }
    }
    return own.map((item) => ({
      evidence: item,
      replaces: item.supersedesId ? (byId.get(item.supersedesId) ?? null) : null,
      replacedBy: supersededBy.get(item.id) ?? null,
      inactive: item.withdrawn || supersededBy.has(item.id),
    }));
  });

  protected readonly resources = computed(
    () => this.learning.catalog()?.resourcesByCompetency.get(this.competencyId()) ?? [],
  );
  protected readonly activities = computed(
    () => this.learning.catalog()?.activitiesByCompetency.get(this.competencyId()) ?? [],
  );
  protected readonly questionCount = computed(
    () => this.learning.catalog()?.questionsByCompetency.get(this.competencyId())?.length ?? 0,
  );

  constructor() {
    // Start the declaration form at the current declared level when the competency changes.
    effect(() => {
      this.declareLevelValue.set(this.learning.statusOf(this.competencyId()).declaredLevel);
    });
  }

  protected criteriaFor(level: PositiveLevel): string[] {
    const specific = this.competency()?.levelCriteria[level];
    return specific && specific.length > 0 ? specific : LEVEL_DEFINITIONS[level].observableCriteria;
  }

  protected setLevel(event: Event): void {
    this.declareLevelValue.set(
      Number((event.target as HTMLSelectElement).value) as CompetencyLevel,
    );
  }

  protected async declare(): Promise<void> {
    this.error.set('');
    this.success.set('');
    this.saving.set(true);
    try {
      await this.repository.declareLevel(
        this.competencyId(),
        this.declareLevelValue(),
        this.declareNote(),
      );
      this.declareNote.set('');
      this.success.set(
        'Nivell declarat desat. Recorda que declarar un nivell no el verifica: calen evidències.',
      );
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No s’ha pogut desar el nivell.');
    } finally {
      this.saving.set(false);
    }
  }

  private describeRequirements(requirements: readonly CompetencyRequirement[]) {
    const catalog = this.learning.catalog();
    return requirements.map((requirement) => {
      const target = catalog?.competencyById.get(requirement.competencyId);
      const effective = this.learning.statusOf(requirement.competencyId).effectiveLevel;
      return {
        id: requirement.competencyId,
        name: target?.name ?? requirement.competencyId,
        minLevel: requirement.minLevel,
        effective,
        met: effective >= requirement.minLevel,
      };
    });
  }
}
