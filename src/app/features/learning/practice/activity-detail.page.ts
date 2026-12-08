import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ActivityAttempt } from '../../../domain/learner-model';
import { LearningRepository } from '../../../platform/learning/learning.repository';
import { LearningService } from '../../../platform/learning/learning.service';
import { ACTIVITY_KIND_LABELS, formatMinutes, levelLabel } from '../../../shared/labels';
import { LearningStateComponent } from '../../../shared/ui/learning-state.component';

@Component({
  selector: 'app-activity-detail-page',
  imports: [DatePipe, FormsModule, RouterLink, LearningStateComponent],
  template: `
    <app-learning-state>
      @if (activity(); as act) {
        <header class="page-header">
          <div>
            <p class="eyebrow"><a class="text-link" routerLink="/practice">Pràctica</a></p>
            <h1>{{ act.title }}</h1>
            <p class="cluster">
              <span class="chip accent">{{ kindLabels[act.kind] }}</span>
              <span class="chip">Nivell {{ levelText(act.level) }}</span>
              <span class="chip">{{ minutes(act.estimatedMinutes) }}</span>
            </p>
          </div>
        </header>

        @if (error()) {
          <div class="notice error" role="alert">{{ error() }}</div>
        }
        @if (message()) {
          <p class="notice success" role="status">{{ message() }}</p>
        }

        <section class="card stack" aria-labelledby="obj-title">
          <h2 id="obj-title" class="card-heading">Objectiu</h2>
          <p>{{ act.objective }}</p>
          <h3>Enunciat</h3>
          <p class="prose">{{ act.statement }}</p>
          <h3>Què has de poder mostrar</h3>
          <p class="prose">{{ act.evidenceOfCompletion }}</p>
        </section>

        <section class="card stack" aria-labelledby="comp-title">
          <h2 id="comp-title" class="card-heading">Competències</h2>
          <ul class="cluster">
            @for (id of act.competencyIds; track id) {
              <li>
                <a class="text-link" [routerLink]="['/competencies', id]">{{
                  competencyName(id)
                }}</a>
              </li>
            }
          </ul>
          @if (act.prerequisites.length > 0) {
            <h3>Prerequisits</h3>
            <ul class="prose-list">
              @for (req of act.prerequisites; track req.competencyId) {
                <li>
                  {{ competencyName(req.competencyId) }}, nivell {{ levelText(req.minLevel) }}:
                  @if (prereqMet(req.competencyId, req.minLevel)) {
                    <span class="chip success">Complert</span>
                  } @else {
                    <span class="chip warning">Pendent</span>
                  }
                </li>
              }
            </ul>
            @if (hasUnmetPrereqs()) {
              <p class="callout">
                Et falten alguns prerequisits. Pots continuar igualment, però potser et costarà més.
              </p>
            }
          }
        </section>

        @if (act.kind === 'project') {
          <section class="card stack" aria-labelledby="port-title">
            <h2 id="port-title" class="card-heading">Portafolis</h2>
            @if (act.portfolioOutcome) {
              <p class="prose">{{ act.portfolioOutcome }}</p>
            }
            @if (existingProject(); as project) {
              <p>
                Aquest projecte ja és al teu
                <a class="text-link" routerLink="/portfolio">portafolis</a> ({{ project.title }}).
              </p>
            } @else {
              <div>
                <button
                  class="button secondary"
                  type="button"
                  [disabled]="busy()"
                  (click)="addToPortfolio()"
                >
                  Afegeix al portafolis
                </button>
              </div>
            }
          </section>
        }

        @if (attempt(); as att) {
          <section class="card stack" aria-labelledby="hints-title">
            <h2 id="hints-title" class="card-heading">Pistes</h2>
            @if (act.hints.length === 0) {
              <p class="muted">Aquesta activitat no té pistes.</p>
            } @else {
              <p class="muted" role="status" aria-live="polite">
                {{ att.hintsRevealed }} de {{ act.hints.length }} pistes mostrades.
              </p>
              <ol class="prose-list">
                @for (hint of act.hints.slice(0, att.hintsRevealed); track $index) {
                  <li class="prose">{{ hint }}</li>
                }
              </ol>
              @if (att.hintsRevealed < act.hints.length) {
                <div>
                  <button
                    class="button secondary"
                    type="button"
                    [disabled]="busy()"
                    (click)="nextHint(att)"
                  >
                    Mostra la pista següent
                  </button>
                </div>
              }
            }
          </section>

          <section class="card stack" aria-labelledby="work-title">
            <h2 id="work-title" class="card-heading">El teu treball</h2>
            <div class="field">
              <label for="answer">Resposta o notes</label>
              <textarea id="answer" rows="8" [(ngModel)]="answer"></textarea>
            </div>
            <div class="field">
              <label for="link">
                Enllaç al repositori o al resultat
                @if (act.kind === 'project') {
                  (obligatori)
                } @else {
                  (opcional)
                }
              </label>
              <input id="link" type="url" inputmode="url" [(ngModel)]="link" />
              <p class="field-help">Només s’accepten enllaços http o https.</p>
            </div>
            <div class="form-actions">
              <button
                class="button primary"
                type="button"
                [disabled]="busy()"
                (click)="saveWork(att)"
              >
                Desa
              </button>
            </div>
          </section>

          <section class="card stack" aria-labelledby="crit-title">
            <h2 id="crit-title" class="card-heading">Criteris d’avaluació</h2>
            <p class="muted">
              És una autoavaluació: marca un criteri només si has comprovat honestament que el
              compleixes.
            </p>
            <div class="option-list">
              @for (criterion of act.evaluationCriteria; track $index) {
                <label>
                  <input
                    type="checkbox"
                    [checked]="att.criteriaMet.includes($index)"
                    [disabled]="busy()"
                    (change)="toggleCriterion(att, $index)"
                  />
                  <span>{{ criterion }}</span>
                </label>
              }
            </div>
          </section>

          <section class="card stack" aria-labelledby="sol-title">
            <h2 id="sol-title" class="card-heading">Solució de referència</h2>
            @if (act.referenceSolution === null) {
              <p class="muted">Aquesta activitat no té solució de referència.</p>
            } @else if (att.solutionViewed) {
              <p class="prose">{{ act.referenceSolution }}</p>
            } @else if (confirmSolution()) {
              <div class="callout" role="alert">
                <p>
                  Si mires la solució abans d’acabar, el nivell evidenciat en completar l’activitat
                  baixarà un nivell. No es pot desfer.
                </p>
                <div class="form-actions">
                  <button
                    class="button danger"
                    type="button"
                    [disabled]="busy()"
                    (click)="revealSolution(att)"
                  >
                    Sí, mostra la solució
                  </button>
                  <button
                    class="button secondary"
                    type="button"
                    (click)="confirmSolution.set(false)"
                  >
                    Cancel·la
                  </button>
                </div>
              </div>
            } @else {
              <div>
                <button class="button secondary" type="button" (click)="confirmSolution.set(true)">
                  Mostra la solució
                </button>
              </div>
            }
          </section>

          <section class="card stack" aria-labelledby="done-title">
            <h2 id="done-title" class="card-heading">Completa l’activitat</h2>
            @if (!canComplete(att)) {
              <p class="muted">
                Per completar-la cal marcar tots els criteris
                @if (act.kind === 'project') {
                  i indicar l’enllaç al repositori o al resultat
                }
                .
              </p>
            }
            <div>
              <button
                class="button primary"
                type="button"
                [disabled]="busy() || !canComplete(att)"
                (click)="complete(att)"
              >
                Marca com a completada
              </button>
            </div>
          </section>
        } @else {
          <section class="card stack">
            <h2 class="card-heading">Comença l’activitat</h2>
            <p class="muted">
              No es registra res fins que premes el botó: pots llegir l’enunciat sense compromís.
            </p>
            <div>
              <button
                class="button primary"
                type="button"
                [disabled]="busy()"
                (click)="start(act.id)"
              >
                Comença
              </button>
            </div>
          </section>
        }

        <section class="card stack" aria-labelledby="hist-title">
          <h2 id="hist-title" class="card-heading">Historial d’intents completats</h2>
          @if (completed().length === 0) {
            <p class="muted">Encara no has completat aquesta activitat.</p>
          } @else {
            <ul class="item-list">
              @for (item of completed(); track item.id) {
                <li class="item">
                  <p>
                    <strong>{{ item.completedAt | date: 'dd/MM/yyyy HH:mm' }}</strong>
                  </p>
                  <p class="muted">
                    Pistes usades: {{ item.hintsRevealed }} ·
                    {{
                      item.solutionViewed ? 'Has consultat la solució' : 'Sense veure la solució'
                    }}
                  </p>
                </li>
              }
            </ul>
          }
        </section>
      } @else {
        <div class="empty-state">
          <h1>Activitat no trobada</h1>
          <p>L’activitat «{{ activityId() }}» no existeix al catàleg.</p>
          <a class="button primary" routerLink="/practice">Torna a la pràctica</a>
        </div>
      }
    </app-learning-state>
  `,
})
export class ActivityDetailPage {
  readonly activityId = input.required<string>();

  private readonly learning = inject(LearningService);
  private readonly repository = inject(LearningRepository);

  protected readonly kindLabels = ACTIVITY_KIND_LABELS;
  protected readonly answer = signal('');
  protected readonly link = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly confirmSolution = signal(false);

  protected readonly activity = computed(
    () => this.learning.catalog()?.activityById.get(this.activityId()) ?? null,
  );

  protected readonly attempt = computed<ActivityAttempt | null>(
    () =>
      this.learning
        .snapshot()
        .attempts.find(
          (item) => item.activityId === this.activityId() && item.status !== 'completed',
        ) ?? null,
  );

  protected readonly completed = computed(() =>
    this.learning
      .snapshot()
      .attempts.filter(
        (item) => item.activityId === this.activityId() && item.status === 'completed',
      )
      .sort((a, b) => (b.completedAt?.getTime() ?? 0) - (a.completedAt?.getTime() ?? 0)),
  );

  protected readonly existingProject = computed(
    () =>
      this.learning.snapshot().projects.find((item) => item.activityId === this.activityId()) ??
      null,
  );

  protected readonly hasUnmetPrereqs = computed(
    () =>
      this.activity()?.prerequisites.some(
        (req) => !this.prereqMet(req.competencyId, req.minLevel),
      ) ?? false,
  );

  private loadedAttemptId: string | null = null;

  constructor() {
    effect(() => {
      const attempt = this.attempt();
      untracked(() => {
        if ((attempt?.id ?? null) !== this.loadedAttemptId) {
          this.loadedAttemptId = attempt?.id ?? null;
          this.answer.set(attempt?.answer ?? '');
          this.link.set(attempt?.link ?? '');
          this.confirmSolution.set(false);
        }
      });
    });
  }

  protected levelText(level: 1 | 2 | 3 | 4): string {
    return levelLabel(level);
  }

  protected minutes(value: number): string {
    return formatMinutes(value);
  }

  protected competencyName(id: string): string {
    return this.learning.catalog()?.competencyById.get(id)?.name ?? id;
  }

  protected prereqMet(competencyId: string, minLevel: number): boolean {
    return this.learning.statusOf(competencyId).effectiveLevel >= minLevel;
  }

  protected canComplete(attempt: ActivityAttempt): boolean {
    const act = this.activity();
    if (!act) {
      return false;
    }
    const all = act.evaluationCriteria.every((_, index) => attempt.criteriaMet.includes(index));
    return all && (act.kind !== 'project' || this.link().trim() !== '');
  }

  protected start(activityId: string): Promise<void> {
    return this.run(async () => {
      await this.repository.getOrStartAttempt(activityId);
      this.message.set('Activitat començada.');
    });
  }

  protected nextHint(attempt: ActivityAttempt): Promise<void> {
    return this.run(() =>
      this.repository.updateAttempt(attempt.id, { hintsRevealed: attempt.hintsRevealed + 1 }),
    );
  }

  protected saveWork(attempt: ActivityAttempt): Promise<void> {
    return this.run(async () => {
      await this.repository.updateAttempt(attempt.id, {
        answer: this.answer(),
        link: this.link(),
      });
      this.message.set('Treball desat.');
    });
  }

  protected toggleCriterion(attempt: ActivityAttempt, index: number): Promise<void> {
    const met = attempt.criteriaMet.includes(index)
      ? attempt.criteriaMet.filter((item) => item !== index)
      : [...attempt.criteriaMet, index];
    return this.run(() => this.repository.updateAttempt(attempt.id, { criteriaMet: met }));
  }

  protected revealSolution(attempt: ActivityAttempt): Promise<void> {
    return this.run(async () => {
      await this.repository.updateAttempt(attempt.id, { solutionViewed: true });
      this.confirmSolution.set(false);
    });
  }

  protected complete(attempt: ActivityAttempt): Promise<void> {
    const act = this.activity();
    if (!act) {
      return Promise.resolve();
    }
    return this.run(async () => {
      await this.repository.updateAttempt(attempt.id, {
        answer: this.answer(),
        link: this.link(),
      });
      const result = await this.repository.completeAttempt(attempt.id, act);
      this.message.set(
        `Activitat completada. S’han creat ${result.evidenceCreated} evidències d’aprenentatge.`,
      );
    });
  }

  protected addToPortfolio(): Promise<void> {
    const act = this.activity();
    if (!act) {
      return Promise.resolve();
    }
    return this.run(async () => {
      await this.repository.saveProject(null, {
        activityId: act.id,
        title: act.title,
        description: act.objective,
        technologies: [],
        competencyIds: act.competencyIds,
        repositoryUrl: this.attempt()?.link ?? null,
        resultUrl: null,
      });
      this.message.set('Projecte afegit al portafolis.');
    });
  }

  private async run(action: () => Promise<unknown>): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      await action();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No s’ha pogut desar.');
    } finally {
      this.busy.set(false);
    }
  }
}
