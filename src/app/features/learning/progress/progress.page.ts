import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { activeEvidence } from '../../../domain/competency-status';
import { buildLearningJson, buildLearningMarkdown } from '../../../domain/exporters';
import { EVIDENCE_KINDS, Evidence } from '../../../domain/learner-model';
import { LearningRepository } from '../../../platform/learning/learning.repository';
import { LearningService } from '../../../platform/learning/learning.service';
import { EVIDENCE_LABELS, formatMinutes, levelLabel } from '../../../shared/labels';
import { IconComponent } from '../../../shared/ui/icon.component';
import { LearningStateComponent } from '../../../shared/ui/learning-state.component';
import { LevelMeterComponent } from '../../../shared/ui/level-meter.component';

const PAGE_SIZE = 50;

function todayIso(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

@Component({
  selector: 'app-progress-page',
  imports: [
    DatePipe,
    FormsModule,
    IconComponent,
    RouterLink,
    LearningStateComponent,
    LevelMeterComponent,
  ],
  template: `
    <header class="page-header">
      <div>
        <p class="eyebrow">Progrés</p>
        <h1>El teu progrés</h1>
        <p>
          «Declarat» és el que tu dius que saps; «verificat» només ho és quan hi ha evidències
          d’exercicis, projectes o diagnòstic. Completar un recurs no vol dir dominar una
          competència.
        </p>
      </div>
    </header>

    <app-learning-state>
      @if (error()) {
        <div class="notice error" role="alert">{{ error() }}</div>
      }
      @if (message()) {
        <p class="notice success" role="status">{{ message() }}</p>
      }

      <section class="stack" aria-labelledby="stats-title">
        <h2 id="stats-title" class="section-title">Resum</h2>
        <div class="stat-grid">
          <div class="card stat tile">
            <span class="icon-tile highlight"><app-icon name="shield" [size]="18" /></span>
            <strong>{{ verifiedCount() }}</strong
            ><span>Competències amb nivell verificat</span>
          </div>
          <div class="card stat tile">
            <span class="icon-tile"><app-icon name="diagnostic" [size]="18" /></span>
            <strong>{{ declaredCount() }}</strong
            ><span>Competències declarades</span>
          </div>
          <div class="card stat tile">
            <span class="icon-tile"><app-icon name="practice" [size]="18" /></span>
            <strong>{{ completedActivities() }}</strong
            ><span>Activitats completades</span>
          </div>
          <div class="card stat tile">
            <span class="icon-tile highlight"><app-icon name="resources" [size]="18" /></span>
            <strong>{{ completedResources() }}</strong
            ><span>Recursos completats</span>
          </div>
          <div class="card stat tile">
            <span class="icon-tile"><app-icon name="clock" [size]="18" /></span>
            <strong>{{ studyHours() }} h</strong><span>Hores d’estudi registrades</span>
          </div>
        </div>
        <h3 class="subtle-title">Evidències actives per tipus</h3>
        <ul class="cluster chip-list">
          @for (kind of evidenceKinds; track kind) {
            <li class="chip" [class.highlight]="evidenceCounts()[kind] > 0">
              {{ evidenceLabels[kind] }}: {{ evidenceCounts()[kind] }}
            </li>
          }
        </ul>
      </section>

      <section class="stack" aria-labelledby="comp-title">
        <h2 id="comp-title" class="section-title">Competències</h2>
        @if (groups().length === 0) {
          <div class="empty-state">
            <span class="icon-tile highlight"><app-icon name="progress" [size]="20" /></span>
            <p>
              Encara no has declarat ni verificat cap competència. Fes el diagnòstic o completa
              activitats per veure’n el progrés.
            </p>
            <div class="cluster">
              <a class="button secondary" routerLink="/diagnostic">Diagnòstic</a>
              <a class="button secondary" routerLink="/practice">Pràctica</a>
            </div>
          </div>
        } @else {
          <p class="legend muted">
            <span class="level-key"
              ><span class="swatch declared"></span> Declarat (el que tu dius)</span
            >
            <span class="level-key"
              ><span class="swatch verified"></span> Verificat (amb evidències)</span
            >
          </p>
          @for (group of groups(); track group.id) {
            <section class="card group-card" [attr.aria-labelledby]="'grp-' + group.id">
              <h3 [id]="'grp-' + group.id" class="card-heading">
                <span class="icon-tile"><app-icon name="specialties" [size]="18" /></span>
                {{ group.name }}
              </h3>
              <ul class="comp-rows">
                @for (row of group.rows; track row.id) {
                  <li>
                    <span class="comp-name">
                      <a class="text-link" [routerLink]="['/competencies', row.id]">{{
                        row.name
                      }}</a>
                      @if (row.needsReview) {
                        <span class="chip warning">Cal revisar</span>
                      }
                    </span>
                    <app-level-meter [verified]="row.verified" [declared]="row.declared" />
                    <span class="muted levels"
                      >Declarat: {{ levelText(row.declared) }} · Verificat:
                      {{ levelText(row.verified) }}</span
                    >
                  </li>
                }
              </ul>
            </section>
          }
        }
      </section>

      <section class="stack" aria-labelledby="ev-title">
        <h2 id="ev-title" class="section-title">Evidències</h2>
        @if (timeline().length === 0) {
          <div class="empty-state">
            <span class="icon-tile highlight"><app-icon name="shield" [size]="20" /></span>
            <p>
              Encara no hi ha evidències. Es creen en completar exercicis, projectes o el
              diagnòstic.
            </p>
          </div>
        } @else {
          <ul class="timeline evidence-timeline">
            @for (item of visibleTimeline(); track item.evidence.id) {
              <li [class.inactive]="!item.active">
                <p class="ev-head">
                  <strong>{{ evidenceLabels[item.evidence.kind] }}</strong>
                  <span class="chip accent">Nivell {{ item.evidence.level }}</span>
                </p>
                <p class="muted ev-meta">
                  {{ competencyName(item.evidence.competencyId) }} ·
                  {{ item.evidence.createdAt | date: 'dd/MM/yyyy HH:mm' }}
                </p>
                @if (item.evidence.withdrawn) {
                  <p class="muted">Retirada. Motiu: {{ item.evidence.note }}</p>
                } @else if (!item.active) {
                  <p class="muted">Evidència retirada o substituïda: ja no compta.</p>
                } @else if (item.evidence.note) {
                  <p class="muted">{{ item.evidence.note }}</p>
                }
                @if (item.evidence.link && item.active) {
                  <p>
                    <a
                      class="text-link"
                      [href]="item.evidence.link"
                      target="_blank"
                      rel="noopener noreferrer"
                      >Enllaç</a
                    >
                  </p>
                }
                @if (item.active) {
                  @if (withdrawingId() === item.evidence.id) {
                    <div class="callout">
                      <div class="field">
                        <label [for]="'reason-' + item.evidence.id">Motiu de la retirada</label>
                        <input
                          [id]="'reason-' + item.evidence.id"
                          type="text"
                          [(ngModel)]="reason"
                        />
                      </div>
                      <p class="muted">
                        La retirada queda registrada i pot abaixar el nivell verificat.
                      </p>
                      <div class="form-actions">
                        <button
                          class="button danger"
                          type="button"
                          [disabled]="busy()"
                          (click)="confirmWithdraw(item.evidence)"
                        >
                          Confirma la retirada
                        </button>
                        <button class="button secondary" type="button" (click)="cancelWithdraw()">
                          Cancel·la
                        </button>
                      </div>
                    </div>
                  } @else {
                    <button
                      class="button secondary small"
                      type="button"
                      (click)="startWithdraw(item.evidence.id)"
                    >
                      Retira
                    </button>
                  }
                }
              </li>
            }
          </ul>
          @if (timeline().length > shown()) {
            <div>
              <button class="button secondary" type="button" (click)="showMore()">
                Mostra’n més
              </button>
            </div>
          }
        }
      </section>

      <section class="stack" aria-labelledby="ses-title">
        <h2 id="ses-title" class="section-title">Sessions d’estudi</h2>
        <form
          class="card session-form"
          (submit)="$event.preventDefault(); addSession()"
          aria-label="Nova sessió d’estudi"
        >
          <div class="session-fields">
            <div class="field">
              <label for="s-date">Data</label>
              <input id="s-date" type="date" [(ngModel)]="sessionDate" name="date" required />
            </div>
            <div class="field">
              <label for="s-min">Durada (minuts, 5 a 600)</label>
              <input
                id="s-min"
                type="number"
                min="5"
                max="600"
                [(ngModel)]="sessionMinutes"
                name="minutes"
                required
              />
            </div>
            <div class="field note-field">
              <label for="s-note">Nota</label>
              <textarea id="s-note" rows="3" [(ngModel)]="sessionNote" name="note"></textarea>
            </div>
            <div class="field comp-field">
              <label for="s-comp">Competències (opcional)</label>
              <select id="s-comp" multiple size="4" [(ngModel)]="sessionCompetencies" name="comps">
                @for (group of competencyGroups(); track group.id) {
                  <optgroup [label]="group.name">
                    @for (c of group.competencies; track c.id) {
                      <option [value]="c.id">{{ c.name }}</option>
                    }
                  </optgroup>
                }
              </select>
            </div>
          </div>
          <div class="form-actions">
            <button class="button primary" type="submit" [disabled]="busy()">
              Afegeix la sessió
            </button>
          </div>
        </form>
        @if (sessions().length === 0) {
          <div class="empty-state"><p>Encara no has registrat cap sessió d’estudi.</p></div>
        } @else {
          <ul class="item-list session-list">
            @for (session of sessions(); track session.id) {
              <li class="item">
                <p class="session-head">
                  <app-icon name="clock" [size]="16" />
                  <strong>{{ session.startedAt | date: 'dd/MM/yyyy' }}</strong> ·
                  {{ minutes(session.durationMinutes) }}
                </p>
                @if (session.competencyIds.length > 0) {
                  <p class="cluster">
                    @for (id of session.competencyIds; track id) {
                      <span class="chip">{{ competencyName(id) }}</span>
                    }
                  </p>
                }
                @if (session.note) {
                  <p class="prose">{{ session.note }}</p>
                }
              </li>
            }
          </ul>
        }
      </section>

      <section class="card export-card" aria-labelledby="exp-title">
        <div class="export-text">
          <h2 id="exp-title" class="card-heading">
            <span class="icon-tile highlight"><app-icon name="data" [size]="18" /></span>
            Exporta les teves dades
          </h2>
          <p>
            L’exportació és un fitxer local que es baixa al teu dispositiu: no s’envia enlloc. El
            Markdown és compatible amb eines com Obsidian (sense cap integració).
          </p>
        </div>
        <div class="cluster export-actions">
          <button class="button secondary" type="button" (click)="exportMarkdown()">
            Exporta en Markdown
          </button>
          <button class="button secondary" type="button" (click)="exportJson()">
            Exporta en JSON
          </button>
        </div>
      </section>
    </app-learning-state>
  `,
  styles: `
    .stat-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
      gap: var(--space-4);
    }

    .tile {
      align-content: start;
      gap: var(--space-2);
      padding: var(--space-4);
    }

    .tile .icon-tile {
      width: 2.25rem;
      height: 2.25rem;
      margin-bottom: var(--space-2);
      color: var(--accent-strong);
    }

    .tile .icon-tile.highlight {
      color: var(--highlight-strong);
    }

    .tile > span:last-child {
      font-size: var(--text-xs);
      line-height: 1.4;
    }

    .subtle-title {
      color: var(--muted);
      font-size: var(--text-sm);
      font-weight: 650;
      margin-top: var(--space-3);
    }

    .chip-list {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .legend {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-5);
    }

    .level-key {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }

    .swatch {
      width: 0.85rem;
      height: 0.45rem;
      border-radius: var(--radius-pill);
    }

    .swatch.declared {
      box-shadow: inset 0 0 0 1.5px var(--accent-strong);
    }

    .swatch.verified {
      background: var(--highlight);
    }

    .group-card .card-heading {
      margin-bottom: var(--space-3);
    }

    .comp-rows {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .comp-rows li {
      display: grid;
      grid-template-columns: minmax(0, 1.4fr) auto minmax(0, 1.2fr);
      align-items: center;
      gap: var(--space-4);
      border-top: 1px solid var(--border);
      padding: var(--space-3) 0;
    }

    .comp-rows li:first-child {
      border-top: 0;
    }

    .comp-name {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      font-weight: 600;
    }

    .levels {
      font-size: var(--text-xs);
      text-align: right;
    }

    .evidence-timeline {
      gap: var(--space-4);
    }

    .evidence-timeline li {
      display: grid;
      justify-items: start;
      gap: var(--space-1);
    }

    .ev-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
    }

    .ev-meta {
      font-size: var(--text-xs);
    }

    .evidence-timeline .callout {
      width: 100%;
      max-width: 36rem;
    }

    .small {
      min-height: 2rem;
      margin-top: var(--space-1);
      padding: 0.3rem 0.8rem;
    }

    .session-form {
      max-width: var(--content-width);
    }

    .session-fields {
      display: grid;
      grid-template-columns: 12rem 14rem minmax(0, 1fr);
      grid-template-areas:
        'date minutes note'
        'comp comp note';
      gap: 0 var(--space-4);
    }

    .session-fields > .field:nth-child(1) {
      grid-area: date;
    }

    .session-fields > .field:nth-child(2) {
      grid-area: minutes;
    }

    .note-field {
      grid-area: note;
      align-content: start;
    }

    .note-field textarea {
      min-height: 5.5rem;
    }

    .comp-field {
      grid-area: comp;
    }

    .session-form .form-actions {
      margin-top: var(--space-2);
    }

    .session-list {
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr));
    }

    .session-head {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      color: var(--text);
    }

    .session-head app-icon {
      color: var(--highlight-strong);
    }

    .export-card {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-4) var(--space-6);
      border-color: color-mix(in srgb, var(--highlight) 30%, var(--border));
    }

    .export-text {
      flex: 1 1 24rem;
      min-width: 0;
    }

    .export-text .card-heading {
      margin-bottom: var(--space-2);
    }

    .export-actions {
      gap: var(--space-3);
    }

    @media (max-width: 960px) {
      .session-fields {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        grid-template-areas:
          'date minutes'
          'note note'
          'comp comp';
      }
    }

    @media (max-width: 760px) {
      .comp-rows li {
        grid-template-columns: minmax(0, 1fr);
        gap: var(--space-2);
      }

      .levels {
        text-align: left;
      }

      .session-fields {
        grid-template-columns: minmax(0, 1fr);
        grid-template-areas: 'date' 'minutes' 'note' 'comp';
      }

      .export-actions .button {
        flex: 1 1 auto;
      }
    }
  `,
})
export class ProgressPage {
  private readonly learning = inject(LearningService);
  private readonly repository = inject(LearningRepository);

  protected readonly evidenceKinds = EVIDENCE_KINDS;
  protected readonly evidenceLabels = EVIDENCE_LABELS;

  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');

  protected readonly shown = signal(PAGE_SIZE);
  protected readonly withdrawingId = signal<string | null>(null);
  protected readonly reason = signal('');

  protected readonly sessionDate = signal(todayIso());
  protected readonly sessionMinutes = signal<number | null>(30);
  protected readonly sessionCompetencies = signal<string[]>([]);
  protected readonly sessionNote = signal('');

  private readonly active = computed(() => activeEvidence(this.learning.snapshot().evidence));

  protected readonly verifiedCount = computed(
    () => [...this.learning.statuses().values()].filter((s) => s.verifiedLevel >= 1).length,
  );
  protected readonly declaredCount = computed(
    () => [...this.learning.statuses().values()].filter((s) => s.declaredLevel >= 1).length,
  );
  protected readonly evidenceCounts = computed(() => {
    const counts = Object.fromEntries(EVIDENCE_KINDS.map((kind) => [kind, 0])) as Record<
      string,
      number
    >;
    for (const item of this.active()) {
      counts[item.kind] = (counts[item.kind] ?? 0) + 1;
    }
    return counts;
  });
  protected readonly completedActivities = computed(
    () =>
      new Set(
        this.learning
          .snapshot()
          .attempts.filter((a) => a.status === 'completed')
          .map((a) => a.activityId),
      ).size,
  );
  protected readonly completedResources = computed(
    () =>
      this.learning.snapshot().resourceProgress.filter((item) => item.status === 'completed')
        .length,
  );
  protected readonly studyHours = computed(() => {
    const total = this.learning
      .snapshot()
      .sessions.reduce((sum, session) => sum + session.durationMinutes, 0);
    return Math.round((total / 60) * 10) / 10;
  });

  protected readonly groups = computed(() => {
    const catalog = this.learning.catalog();
    if (!catalog) {
      return [];
    }
    return catalog.specialties
      .map((specialty) => ({
        id: specialty.id,
        name: specialty.name,
        rows: catalog.competencies
          .filter((c) => c.specialtyId === specialty.id)
          .map((c) => {
            const status = this.learning.statusOf(c.id);
            return {
              id: c.id,
              name: c.name,
              declared: status.declaredLevel,
              verified: status.verifiedLevel,
              needsReview: status.needsReview,
            };
          })
          .filter((row) => row.declared > 0 || row.verified > 0),
      }))
      .filter((group) => group.rows.length > 0);
  });

  protected readonly competencyGroups = computed(() => {
    const catalog = this.learning.catalog();
    if (!catalog) {
      return [];
    }
    return catalog.specialties
      .map((specialty) => ({
        id: specialty.id,
        name: specialty.name,
        competencies: catalog.competencies.filter((c) => c.specialtyId === specialty.id),
      }))
      .filter((group) => group.competencies.length > 0);
  });

  protected readonly timeline = computed(() => {
    const activeIds = new Set(this.active().map((item) => item.id));
    return [...this.learning.snapshot().evidence]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((evidence) => ({ evidence, active: activeIds.has(evidence.id) }));
  });
  protected readonly visibleTimeline = computed(() => this.timeline().slice(0, this.shown()));

  protected readonly sessions = computed(() =>
    [...this.learning.snapshot().sessions].sort(
      (a, b) => b.startedAt.getTime() - a.startedAt.getTime(),
    ),
  );

  protected levelText(level: 0 | 1 | 2 | 3 | 4): string {
    return levelLabel(level);
  }

  protected minutes(value: number): string {
    return formatMinutes(value);
  }

  protected competencyName(id: string): string {
    return this.learning.catalog()?.competencyById.get(id)?.name ?? id;
  }

  protected showMore(): void {
    this.shown.update((value) => value + PAGE_SIZE);
  }

  protected startWithdraw(id: string): void {
    this.withdrawingId.set(id);
    this.reason.set('');
    this.error.set('');
  }

  protected cancelWithdraw(): void {
    this.withdrawingId.set(null);
    this.reason.set('');
  }

  protected confirmWithdraw(evidence: Evidence): Promise<void> {
    if (this.reason().trim() === '') {
      this.message.set('');
      this.error.set('Cal indicar el motiu per retirar una evidència.');
      return Promise.resolve();
    }
    return this.run(async () => {
      await this.repository.withdrawEvidence(evidence.id, this.reason().trim());
      this.cancelWithdraw();
      this.message.set('Evidència retirada.');
    });
  }

  protected addSession(): Promise<void> {
    return this.run(async () => {
      const minutes = Number(this.sessionMinutes());
      if (!Number.isFinite(minutes) || minutes < 5 || minutes > 600) {
        throw new Error('La durada ha d’estar entre 5 i 600 minuts.');
      }
      const startedAt = new Date(`${this.sessionDate()}T00:00:00`);
      if (Number.isNaN(startedAt.getTime())) {
        throw new Error('Indica una data vàlida.');
      }
      await this.repository.addStudySession({
        startedAt,
        durationMinutes: Math.round(minutes),
        competencyIds: this.sessionCompetencies(),
        resourceIds: [],
        activityIds: [],
        note: this.sessionNote(),
      });
      this.sessionNote.set('');
      this.sessionCompetencies.set([]);
      this.message.set('Sessió afegida.');
    });
  }

  protected exportMarkdown(): void {
    this.download('md', 'text/markdown', (catalog, now) =>
      buildLearningMarkdown(catalog, this.learning.snapshot(), this.learning.statuses(), now),
    );
  }

  protected exportJson(): void {
    this.download('json', 'application/json', (catalog, now) =>
      buildLearningJson(catalog, this.learning.snapshot(), now),
    );
  }

  private download(
    extension: string,
    mime: string,
    build: (catalog: NonNullable<ReturnType<LearningService['catalog']>>, now: Date) => string,
  ): void {
    const catalog = this.learning.catalog();
    if (!catalog) {
      return;
    }
    this.error.set('');
    try {
      const now = new Date();
      const blob = new Blob([build(catalog, now)], { type: `${mime};charset=utf-8` });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `devpath-aprenentatge-${now.toISOString().slice(0, 10)}.${extension}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      this.message.set('Fitxer generat al teu dispositiu.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No s’ha pogut exportar.');
    }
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
