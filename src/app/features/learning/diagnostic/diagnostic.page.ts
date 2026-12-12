import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Competency, DiagnosticQuestion } from '../../../domain/content-model';
import { CompetencyLevel, COMPETENCY_LEVELS, LEVEL_DEFINITIONS } from '../../../domain/levels';
import {
  DiagnosticResult,
  LearningRepository,
} from '../../../platform/learning/learning.repository';
import { LearningService } from '../../../platform/learning/learning.service';
import { ProgressRingComponent } from '../../../shared/ui/progress-ring.component';
import { LearningStateComponent } from '../../../shared/ui/learning-state.component';

interface AreaGroup {
  key: string;
  specialtyName: string;
  areaName: string;
  competencies: Competency[];
}

interface ReviewedQuestion {
  question: DiagnosticQuestion;
  selectedIndex: number;
  correct: boolean;
}

@Component({
  selector: 'app-diagnostic-page',
  imports: [FormsModule, RouterLink, LearningStateComponent, ProgressRingComponent],
  templateUrl: './diagnostic.page.html',
  styleUrl: './diagnostic.page.scss',
})
export class DiagnosticPage {
  protected readonly learning = inject(LearningService);
  private readonly repository = inject(LearningRepository);

  protected readonly round = Math.round;
  protected readonly levels = COMPETENCY_LEVELS;
  protected readonly levelDefinitions = LEVEL_DEFINITIONS;
  protected readonly steps = ['Perfil', 'Autoavaluació', 'Preguntes'];

  protected readonly step = signal(1);
  protected readonly goalsText = signal('');
  protected readonly careerGoal = signal('');
  protected readonly specialtyIds = signal<string[]>([]);
  protected readonly hoursPerWeek = signal<number | null>(5);
  protected readonly sessionMinutes = signal<number | null>(45);
  protected readonly declared = signal<Record<string, CompetencyLevel>>({});
  protected readonly answers = signal<Record<string, number>>({});
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly result = signal<DiagnosticResult | null>(null);
  protected readonly reviewed = signal<ReviewedQuestion[]>([]);

  private initialized = false;

  protected readonly activeSpecialties = computed(() =>
    (this.learning.catalog()?.specialties ?? []).filter((item) => item.status === 'active'),
  );

  protected readonly groups = computed<AreaGroup[]>(() => {
    const catalog = this.learning.catalog();
    if (!catalog) {
      return [];
    }
    const chosen = new Set(this.specialtyIds());
    const groups: AreaGroup[] = [];
    for (const specialty of catalog.specialties) {
      if (!chosen.has(specialty.id) || specialty.status !== 'active') {
        continue;
      }
      for (const area of specialty.areas) {
        const competencies = catalog.competencies.filter(
          (item) => item.specialtyId === specialty.id && item.areaId === area.id,
        );
        if (competencies.length > 0) {
          groups.push({
            key: `${specialty.id}/${area.id}`,
            specialtyName: specialty.name,
            areaName: area.name,
            competencies,
          });
        }
      }
    }
    return groups;
  });

  /** Competencies declared at level 1 or higher, with the questions that apply. */
  protected readonly questionGroups = computed(() => {
    const catalog = this.learning.catalog();
    if (!catalog) {
      return [];
    }
    const declared = this.declared();
    return this.groups()
      .flatMap((group) => group.competencies)
      .filter((competency) => (declared[competency.id] ?? 0) >= 1)
      .map((competency) => ({
        competency,
        questions: (catalog.questionsByCompetency.get(competency.id) ?? []).filter(
          (question) => question.level <= (declared[competency.id] ?? 0) + 1,
        ),
      }))
      .filter((entry) => entry.questions.length > 0);
  });

  protected readonly answeredCount = computed(() => Object.keys(this.answers()).length);

  constructor() {
    effect(() => {
      if (!this.learning.ready() || this.initialized) {
        return;
      }
      this.initialized = true;
      untracked(() => this.prefill());
    });
  }

  private prefill(): void {
    const profile = this.learning.snapshot().profile;
    if (profile) {
      this.goalsText.set(profile.goals.join('\n'));
      this.careerGoal.set(profile.careerGoal);
      this.specialtyIds.set([...profile.specialtyIds]);
      this.hoursPerWeek.set(profile.availability.hoursPerWeek);
      this.sessionMinutes.set(profile.availability.preferredSessionMinutes);
    }
    const levels: Record<string, CompetencyLevel> = {};
    for (const competency of this.learning.catalog()?.competencies ?? []) {
      levels[competency.id] = this.learning.statusOf(competency.id).declaredLevel;
    }
    this.declared.set(levels);
  }

  protected isSpecialtyChosen(id: string): boolean {
    return this.specialtyIds().includes(id);
  }

  protected toggleSpecialty(id: string, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.specialtyIds.update((ids) =>
      checked ? [...new Set([...ids, id])] : ids.filter((item) => item !== id),
    );
  }

  protected declaredLevel(id: string): CompetencyLevel {
    return this.declared()[id] ?? 0;
  }

  protected setDeclared(id: string, event: Event): void {
    const level = Number((event.target as HTMLSelectElement).value) as CompetencyLevel;
    this.declared.update((current) => ({ ...current, [id]: level }));
  }

  protected criteriaFor(competency: Competency): string[] {
    const level = this.declaredLevel(competency.id);
    if (level === 0) {
      return LEVEL_DEFINITIONS[0].observableCriteria;
    }
    const specific = competency.levelCriteria[level];
    return specific && specific.length > 0 ? specific : LEVEL_DEFINITIONS[level].observableCriteria;
  }

  protected selectedAnswer(questionId: string): number | undefined {
    return this.answers()[questionId];
  }

  protected setAnswer(questionId: string, index: number): void {
    this.answers.update((current) => ({ ...current, [questionId]: index }));
  }

  protected clearAnswer(questionId: string): void {
    this.answers.update((current) => {
      const rest = { ...current };
      delete rest[questionId];
      return rest;
    });
  }

  protected goTo(step: number): void {
    this.error.set('');
    this.step.set(step);
  }

  protected async saveProfile(): Promise<void> {
    this.error.set('');
    const hours = this.hoursPerWeek();
    const minutes = this.sessionMinutes();
    if (hours === null || !Number.isFinite(hours) || hours < 1 || hours > 80) {
      this.error.set('Les hores per setmana han de ser entre 1 i 80.');
      return;
    }
    if (minutes === null || !Number.isFinite(minutes) || minutes < 10 || minutes > 240) {
      this.error.set('La durada de sessió ha de ser entre 10 i 240 minuts.');
      return;
    }
    this.saving.set(true);
    try {
      await this.repository.saveProfile({
        goals: this.goalsText().split('\n'),
        careerGoal: this.careerGoal(),
        specialtyIds: this.specialtyIds(),
        hoursPerWeek: hours,
        preferredSessionMinutes: minutes,
      });
      this.step.set(2);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No s’ha pogut desar el perfil.');
    } finally {
      this.saving.set(false);
    }
  }

  protected async submit(): Promise<void> {
    this.error.set('');
    const declaredLevels = this.groups()
      .flatMap((group) => group.competencies)
      .map((competency) => ({
        competencyId: competency.id,
        level: this.declaredLevel(competency.id),
      }));
    const current = this.answers();
    const answers = this.questionGroups()
      .flatMap((entry) => entry.questions)
      .filter((question) => current[question.id] !== undefined)
      .map((question) => ({ question, selectedIndex: current[question.id] }));
    this.saving.set(true);
    try {
      const result = await this.repository.submitDiagnostic({ declaredLevels, answers });
      this.reviewed.set(
        answers.map(({ question, selectedIndex }) => ({
          question,
          selectedIndex,
          correct: question.correctOptionIndex === selectedIndex,
        })),
      );
      this.result.set(result);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No s’ha pogut desar el diagnòstic.');
    } finally {
      this.saving.set(false);
    }
  }

  protected restart(): void {
    this.result.set(null);
    this.reviewed.set([]);
    this.answers.set({});
    this.step.set(1);
  }
}
