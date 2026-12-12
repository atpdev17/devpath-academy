import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ActivityAttempt } from '../../../domain/learner-model';
import { LearningRepository } from '../../../platform/learning/learning.repository';
import { LearningService } from '../../../platform/learning/learning.service';
import { ACTIVITY_KIND_LABELS, formatMinutes, levelLabel } from '../../../shared/labels';
import { IconComponent } from '../../../shared/ui/icon.component';
import { LearningStateComponent } from '../../../shared/ui/learning-state.component';

@Component({
  selector: 'app-activity-detail-page',
  imports: [DatePipe, FormsModule, IconComponent, RouterLink, LearningStateComponent],
  template: `
    <app-learning-state>
      @if (activity(); as act) {
        <header class="page-header">
          <div>
            <p class="eyebrow"><a class="text-link" routerLink="/practice">Pràctica</a></p>
            <h1>{{ act.title }}</h1>
            <p class="cluster">
              <span class="chip accent">
                <app-icon [name]="act.kind === 'project' ? 'portfolio' : 'practice'" [size]="12" />
                {{ kindLabels[act.kind] }}
              </span>
              <span class="chip">Nivell {{ levelText(act.level) }}</span>
              <span class="chip"
                ><app-icon name="clock" [size]="12" /> {{ minutes(act.estimatedMinutes) }}</span
              >
            </p>
          </div>
        </header>

        @if (error()) {
          <div class="notice error" role="alert">{{ error() }}</div>
        }
        @if (message()) {
          <p class="notice success" role="status">{{ message() }}</p>
        }

        <div class="detail-layout">
          <section class="card actions-card" aria-labelledby="done-title">
            @if (attempt(); as att) {
              <h2 id="done-title" class="card-heading">
                <span class="icon-tile highlight"><app-icon name="check" [size]="18" /></span>
                Completa l’activitat
              </h2>
              <div class="cluster">
                <span class="chip warning"><app-icon name="clock" [size]="12" /> En curs</span>
                @if (completed().length > 0) {
                  <span class="chip success">Completada {{ completed().length }} cop(s)</span>
                }
              </div>
              <dl class="details-list">
                <div>
                  <dt>Criteris</dt>
                  <dd>{{ att.criteriaMet.length }}/{{ act.evaluationCriteria.length }}</dd>
                </div>
                <div>
                  <dt>Pistes usades</dt>
                  <dd>{{ att.hintsRevealed }}/{{ act.hints.length }}</dd>
                </div>
              </dl>
              <div
                class="progress"
                role="progressbar"
                aria-label="Criteris complerts"
                aria-valuemin="0"
                [attr.aria-valuemax]="act.evaluationCriteria.length"
                [attr.aria-valuenow]="att.criteriaMet.length"
              >
                <span [style.width.%]="criteriaPercent(att, act.evaluationCriteria.length)"></span>
              </div>
              @if (!canComplete(att)) {
                <p class="field-help">
                  Per completar-la cal marcar tots els criteris
                  @if (act.kind === 'project') {
                    i indicar l’enllaç al repositori o al resultat
                  }
                  .
                </p>
              }
              <button
                class="button primary block"
                type="button"
                [disabled]="busy() || !canComplete(att)"
                (click)="complete(att)"
              >
                Marca com a completada
              </button>
            } @else {
              <h2 class="card-heading">
                <span class="icon-tile highlight"><app-icon name="arrow" [size]="18" /></span>
                Comença l’activitat
              </h2>
              @if (completed().length > 0) {
                <div class="cluster">
                  <span class="chip success"
                    ><app-icon name="check" [size]="12" /> Completada
                    {{ completed().length }} cop(s)</span
                  >
                </div>
              }
              <p class="muted">
                No es registra res fins que premes el botó: pots llegir l’enunciat sense compromís.
              </p>
              <button
                class="button primary block"
                type="button"
                [disabled]="busy()"
                (click)="start(act.id)"
              >
                Comença
              </button>
            }
          </section>

          <div class="main-column stack">
            <section class="card stack" aria-labelledby="obj-title">
              <h2 id="obj-title" class="card-heading">
                <span class="icon-tile"><app-icon name="diagnostic" [size]="18" /></span>
                Objectiu
              </h2>
              <p class="lead">{{ act.objective }}</p>
              <h3>Enunciat</h3>
              <p class="prose">{{ act.statement }}</p>
            </section>

            @if (attempt(); as att) {
              <section class="card stack" aria-labelledby="hints-title">
                <h2 id="hints-title" class="card-heading">
                  <span class="icon-tile highlight"><app-icon name="spark" [size]="18" /></span>
                  Pistes
                </h2>
                @if (act.hints.length === 0) {
                  <p class="muted">Aquesta activitat no té pistes.</p>
                } @else {
                  <p class="muted" role="status" aria-live="polite">
                    {{ att.hintsRevealed }} de {{ act.hints.length }} pistes mostrades.
                  </p>
                  <ol class="hint-steps">
                    @for (hint of act.hints; track $index) {
                      <li
                        [class.revealed]="$index < att.hintsRevealed"
                        [class.next]="$index === att.hintsRevealed"
                      >
                        <span class="step-number">{{ $index + 1 }}</span>
                        @if ($index < att.hintsRevealed) {
                          <p class="prose">{{ hint }}</p>
                        } @else {
                          <p class="muted">Pista {{ $index + 1 }} (bloquejada)</p>
                        }
                      </li>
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
                <h2 id="work-title" class="card-heading">
                  <span class="icon-tile"><app-icon name="practice" [size]="18" /></span>
                  El teu treball
                </h2>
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
                <h2 id="crit-title" class="card-heading">
                  <span class="icon-tile highlight"><app-icon name="check" [size]="18" /></span>
                  Criteris d’avaluació
                </h2>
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

              <section class="card stack solution-card" aria-labelledby="sol-title">
                <h2 id="sol-title" class="card-heading">
                  <span class="icon-tile warning"><app-icon name="alert" [size]="18" /></span>
                  Solució de referència
                </h2>
                @if (act.referenceSolution === null) {
                  <p class="muted">Aquesta activitat no té solució de referència.</p>
                } @else if (att.solutionViewed) {
                  <div class="cluster">
                    <span class="chip warning">Solució consultada</span>
                  </div>
                  <p class="prose">{{ act.referenceSolution }}</p>
                } @else if (confirmSolution()) {
                  <div class="callout" role="alert">
                    <p>
                      Si mires la solució abans d’acabar, el nivell evidenciat en completar
                      l’activitat baixarà un nivell. No es pot desfer.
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
                  <p class="muted">
                    Intenta-ho primer sense mirar-la: consultar-la té un cost en el nivell
                    evidenciat.
                  </p>
                  <div>
                    <button
                      class="button secondary"
                      type="button"
                      (click)="confirmSolution.set(true)"
                    >
                      Mostra la solució
                    </button>
                  </div>
                }
              </section>
            }

            <section class="card stack" aria-labelledby="hist-title">
              <h2 id="hist-title" class="card-heading">
                <span class="icon-tile"><app-icon name="clock" [size]="18" /></span>
                Historial d’intents completats
              </h2>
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
                          item.solutionViewed
                            ? 'Has consultat la solució'
                            : 'Sense veure la solució'
                        }}
                      </p>
                    </li>
                  }
                </ul>
              }
            </section>
          </div>

          <div class="info-column stack">
            <section class="card stack" aria-labelledby="show-title">
              <h2 id="show-title" class="card-heading">
                <span class="icon-tile"><app-icon name="shield" [size]="18" /></span>
                Què has de poder mostrar
              </h2>
              <p class="prose">{{ act.evidenceOfCompletion }}</p>
            </section>

            <section class="card stack" aria-labelledby="comp-title">
              <h2 id="comp-title" class="card-heading">
                <span class="icon-tile highlight"><app-icon name="specialties" [size]="18" /></span>
                Competències
              </h2>
              <ul class="cluster chip-list">
                @for (id of act.competencyIds; track id) {
                  <li>
                    <a class="chip accent" [routerLink]="['/competencies', id]">{{
                      competencyName(id)
                    }}</a>
                  </li>
                }
              </ul>
              @if (act.prerequisites.length > 0) {
                <h3>Prerequisits</h3>
                <ul class="prereq-list">
                  @for (req of act.prerequisites; track req.competencyId) {
                    <li>
                      <span
                        >{{ competencyName(req.competencyId) }}, nivell
                        {{ levelText(req.minLevel) }}:</span
                      >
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
                    Et falten alguns prerequisits. Pots continuar igualment, però potser et costarà
                    més.
                  </p>
                }
              }
            </section>

            @if (act.kind === 'project') {
              <section class="card stack" aria-labelledby="port-title">
                <h2 id="port-title" class="card-heading">
                  <span class="icon-tile"><app-icon name="portfolio" [size]="18" /></span>
                  Portafolis
                </h2>
                @if (act.portfolioOutcome) {
                  <p class="prose">{{ act.portfolioOutcome }}</p>
                }
                @if (existingProject(); as project) {
                  <p>
                    Aquest projecte ja és al teu
                    <a class="text-link" routerLink="/portfolio">portafolis</a> ({{
                      project.title
                    }}).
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
          </div>
        </div>
      } @else {
        <div class="empty-state">
          <h1>Activitat no trobada</h1>
          <p>L’activitat «{{ activityId() }}» no existeix al catàleg.</p>
          <a class="button primary" routerLink="/practice">Torna a la pràctica</a>
        </div>
      }
    </app-learning-state>
  `,
  styles: `
    .detail-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 21rem;
      grid-template-areas:
        'main actions'
        'main info';
      grid-template-rows: auto 1fr;
      gap: var(--space-5);
      align-items: start;
      max-width: var(--content-width);
      margin-inline: auto;
    }

    .actions-card {
      grid-area: actions;
      display: grid;
      gap: var(--space-3);
      border-color: color-mix(in srgb, var(--accent) 40%, var(--border));
    }

    .actions-card .card-heading {
      margin: 0;
    }

    .main-column {
      grid-area: main;
      min-width: 0;
    }

    .info-column {
      grid-area: info;
      min-width: 0;
    }

    .icon-tile.warning {
      background: var(--warning-soft);
      color: var(--warning);
    }

    .block {
      width: 100%;
    }

    .lead {
      color: var(--text);
      font-size: var(--text-md);
      line-height: 1.6;
    }

    .card > p.lead {
      color: var(--text);
    }

    .actions-card .details-list div {
      padding: var(--space-2) 0;
    }

    .chip-list {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .chip-list .chip {
      text-decoration: none;
      white-space: normal;
    }

    .chip-list .chip:hover {
      background: var(--accent);
      color: var(--accent-contrast);
    }

    .prereq-list {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      font-size: var(--text-sm);
      list-style: none;
    }

    .prereq-list li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }

    .hint-steps {
      display: grid;
      gap: var(--space-3);
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .hint-steps li {
      position: relative;
      display: grid;
      grid-template-columns: 1.9rem minmax(0, 1fr);
      gap: var(--space-3);
      align-items: start;
    }

    .hint-steps li:not(:last-child)::before {
      position: absolute;
      top: 2rem;
      bottom: -0.75rem;
      left: 0.95rem;
      width: 2px;
      background: var(--border);
      content: '';
    }

    .hint-steps li.revealed:not(:last-child)::before {
      background: var(--highlight);
    }

    .step-number {
      display: grid;
      width: 1.9rem;
      height: 1.9rem;
      place-items: center;
      border: 1px solid var(--border-strong);
      border-radius: 50%;
      background: var(--surface-sunken);
      color: var(--muted);
      font-size: var(--text-xs);
      font-weight: 700;
    }

    .hint-steps li.revealed .step-number {
      border-color: transparent;
      background: var(--highlight-soft);
      color: var(--highlight-strong);
    }

    .hint-steps li.next .step-number {
      border-color: var(--accent);
      color: var(--accent-strong);
    }

    .hint-steps p {
      padding-top: 0.3rem;
    }

    .solution-card {
      border-color: color-mix(in srgb, var(--warning) 40%, var(--border));
    }

    @media (max-width: 960px) {
      .detail-layout {
        grid-template-columns: minmax(0, 1fr);
        grid-template-areas:
          'actions'
          'main'
          'info';
        grid-template-rows: auto;
      }
    }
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

  protected criteriaPercent(attempt: ActivityAttempt, total: number): number {
    return total === 0 ? 0 : Math.round((attempt.criteriaMet.length / total) * 100);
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
