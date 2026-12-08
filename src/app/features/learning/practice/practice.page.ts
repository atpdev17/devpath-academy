import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Activity, ActivityKind } from '../../../domain/content-model';
import { PositiveLevel } from '../../../domain/levels';
import { LearningService } from '../../../platform/learning/learning.service';
import { ACTIVITY_KIND_LABELS, formatMinutes, levelLabel } from '../../../shared/labels';
import { IconComponent } from '../../../shared/ui/icon.component';
import { LearningStateComponent } from '../../../shared/ui/learning-state.component';

type MyStatus = 'not-started' | 'in-progress' | 'completed';

const STATUS_LABELS: Record<MyStatus, string> = {
  'not-started': 'Sense començar',
  'in-progress': 'En curs',
  completed: 'Completada',
};

@Component({
  selector: 'app-practice-page',
  imports: [FormsModule, IconComponent, NgTemplateOutlet, RouterLink, LearningStateComponent],
  template: `
    <header class="page-header">
      <div>
        <p class="eyebrow">Pràctica</p>
        <h1>Exercicis i projectes</h1>
        <p>
          Practicar amb criteris d’avaluació és el que verifica un nivell: llegir o veure contingut
          no és suficient.
        </p>
      </div>
    </header>

    <app-learning-state>
      @if (learning.catalog(); as catalog) {
        @if (recommended().length > 0) {
          <section class="stack recommended" aria-labelledby="recommended-title">
            <h2 id="recommended-title" class="section-title">
              <app-icon name="spark" [size]="18" /> Recomanades per a tu
            </h2>
            <ul class="item-list activity-grid">
              @for (activity of recommended(); track activity.id) {
                <li class="item activity-card highlighted">
                  <ng-container
                    *ngTemplateOutlet="row; context: { $implicit: activity }"
                  ></ng-container>
                </li>
              }
            </ul>
          </section>
        }

        <section class="stack" aria-labelledby="all-title">
          <h2 id="all-title" class="section-title">Totes les activitats</h2>
          <form
            class="filters compact-filters"
            (submit)="$event.preventDefault()"
            aria-label="Filtres"
          >
            <div class="field">
              <label for="f-q">Cerca</label>
              <input id="f-q" type="search" [(ngModel)]="keyword" name="q" />
            </div>
            <div class="field">
              <label for="f-spec">Especialitat</label>
              <select id="f-spec" [(ngModel)]="specialty" name="spec">
                <option value="">Totes</option>
                @for (s of catalog.specialties; track s.id) {
                  <option [value]="s.id">{{ s.name }}</option>
                }
              </select>
            </div>
            <div class="field">
              <label for="f-kind">Tipus</label>
              <select id="f-kind" [(ngModel)]="kind" name="kind">
                <option value="">Tots</option>
                @for (k of kinds; track k.id) {
                  <option [value]="k.id">{{ k.label }}</option>
                }
              </select>
            </div>
            <div class="field">
              <label for="f-level">Nivell</label>
              <select id="f-level" [(ngModel)]="level" name="level">
                <option value="">Tots</option>
                @for (l of levels; track l) {
                  <option [value]="l">{{ levelText(l) }}</option>
                }
              </select>
            </div>
            <div class="field">
              <label for="f-status">El meu estat</label>
              <select id="f-status" [(ngModel)]="myStatus" name="status">
                <option value="">Tots</option>
                @for (s of statusOptions; track s.id) {
                  <option [value]="s.id">{{ s.label }}</option>
                }
              </select>
            </div>
          </form>
          <p class="muted result-count" role="status" aria-live="polite">
            {{ filtered().length }} de {{ catalog.activities.length }} activitats.
          </p>
          @if (filtered().length === 0) {
            <div class="empty-state">
              <p>Cap activitat coincideix amb els filtres.</p>
              <button class="button secondary" type="button" (click)="reset()">
                Neteja els filtres
              </button>
            </div>
          } @else {
            <ul class="item-list activity-grid">
              @for (activity of filtered(); track activity.id) {
                <li class="item activity-card">
                  <ng-container
                    *ngTemplateOutlet="row; context: { $implicit: activity }"
                  ></ng-container>
                </li>
              }
            </ul>
          }
        </section>

        <ng-template #row let-activity>
          <div class="card-top">
            <span class="icon-tile" [class.highlight]="activity.kind === 'project'">
              <app-icon
                [name]="activity.kind === 'project' ? 'portfolio' : 'practice'"
                [size]="18"
              />
            </span>
            <span
              class="chip"
              [class.success]="statusOfActivity(activity.id) === 'completed'"
              [class.warning]="statusOfActivity(activity.id) === 'in-progress'"
            >
              @if (statusOfActivity(activity.id) === 'completed') {
                <app-icon name="check" [size]="12" />
              } @else if (statusOfActivity(activity.id) === 'in-progress') {
                <app-icon name="clock" [size]="12" />
              }
              {{ statusLabel(activity.id) }}
            </span>
          </div>
          <h3>
            <a [routerLink]="['/practice', activity.id]">{{ activity.title }}</a>
          </h3>
          <p class="cluster meta">
            <span class="chip accent">{{ kindLabel(activity.kind) }}</span>
            <span class="chip">Nivell {{ levelText(activity.level) }}</span>
            <span class="chip"
              ><app-icon name="clock" [size]="12" /> {{ minutes(activity.estimatedMinutes) }}</span
            >
          </p>
          <p class="cluster competencies">
            @for (id of activity.competencyIds; track id) {
              <span class="chip">{{ competencyName(id) }}</span>
            }
          </p>
        </ng-template>
      }
    </app-learning-state>
  `,
  styles: `
    .section-title {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }

    .recommended .section-title app-icon {
      color: var(--highlight-strong);
    }

    .recommended {
      border: 1px solid color-mix(in srgb, var(--accent) 35%, var(--border));
      border-radius: var(--radius-lg);
      background: linear-gradient(135deg, var(--accent-soft), var(--highlight-soft));
      padding: var(--space-5);
    }

    .compact-filters {
      grid-template-columns: minmax(0, 2fr) repeat(auto-fit, minmax(8.5rem, 1fr));
      padding: var(--space-3) var(--space-4);
    }

    .result-count {
      margin: 0;
    }

    .activity-grid {
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr));
      gap: var(--space-4);
    }

    .activity-card {
      position: relative;
      align-content: start;
      gap: var(--space-3);
    }

    .activity-card:hover {
      border-color: var(--accent);
      box-shadow: var(--shadow);
      transform: translateY(-2px);
    }

    .activity-card.highlighted {
      border-color: color-mix(in srgb, var(--accent) 45%, var(--border));
      background: var(--surface);
    }

    .card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }

    .card-top .chip app-icon {
      display: inline-flex;
    }

    .activity-card h3 a::after {
      position: absolute;
      inset: 0;
      border-radius: var(--radius);
      content: '';
    }

    .activity-card h3 a:focus-visible {
      outline: none;
    }

    .activity-card h3 a:focus-visible::after {
      outline: 2px solid var(--highlight);
      outline-offset: 2px;
    }

    .meta,
    .competencies {
      gap: var(--space-2);
    }

    .competencies .chip {
      white-space: normal;
    }

    @media (max-width: 760px) {
      .recommended {
        padding: var(--space-4);
      }

      .compact-filters {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      .compact-filters .field:first-child {
        grid-column: 1 / -1;
      }
    }
  `,
})
export class PracticePage {
  protected readonly learning = inject(LearningService);

  protected readonly keyword = signal('');
  protected readonly specialty = signal('');
  protected readonly kind = signal('');
  protected readonly level = signal('');
  protected readonly myStatus = signal('');

  protected readonly kinds = (Object.keys(ACTIVITY_KIND_LABELS) as ActivityKind[]).map((id) => ({
    id,
    label: ACTIVITY_KIND_LABELS[id],
  }));
  protected readonly levels: PositiveLevel[] = [1, 2, 3, 4];
  protected readonly statusOptions = (Object.keys(STATUS_LABELS) as MyStatus[]).map((id) => ({
    id,
    label: STATUS_LABELS[id],
  }));

  private readonly statusByActivity = computed(() => {
    const map = new Map<string, MyStatus>();
    for (const attempt of this.learning.snapshot().attempts) {
      if (attempt.status === 'completed') {
        map.set(attempt.activityId, 'completed');
      } else if (map.get(attempt.activityId) !== 'completed') {
        map.set(attempt.activityId, 'in-progress');
      }
    }
    return map;
  });

  protected readonly recommended = computed<Activity[]>(() => {
    const catalog = this.learning.catalog();
    if (!catalog) {
      return [];
    }
    const seen = new Set<string>();
    const result: Activity[] = [];
    for (const rec of this.learning.recommendations()) {
      if ((rec.kind === 'activity' || rec.kind === 'project') && rec.itemId) {
        const activity = catalog.activityById.get(rec.itemId);
        if (activity && !seen.has(activity.id)) {
          seen.add(activity.id);
          result.push(activity);
        }
      }
    }
    return result;
  });

  protected readonly filtered = computed<Activity[]>(() => {
    const catalog = this.learning.catalog();
    if (!catalog) {
      return [];
    }
    const q = this.keyword().trim().toLocaleLowerCase();
    const specialty = this.specialty();
    const kind = this.kind();
    const level = this.level();
    const status = this.myStatus();
    return catalog.activities.filter((activity) => {
      if (kind && activity.kind !== kind) return false;
      if (level && String(activity.level) !== level) return false;
      if (status && this.statusOfActivity(activity.id) !== status) return false;
      if (
        specialty &&
        !activity.competencyIds.some(
          (id) => catalog.competencyById.get(id)?.specialtyId === specialty,
        )
      ) {
        return false;
      }
      if (q) {
        const haystack = [
          activity.title,
          activity.objective,
          ...activity.competencyIds.map((id) => catalog.competencyById.get(id)?.name ?? ''),
        ]
          .join(' ')
          .toLocaleLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  });

  protected statusOfActivity(id: string): MyStatus {
    return this.statusByActivity().get(id) ?? 'not-started';
  }

  protected statusLabel(id: string): string {
    return STATUS_LABELS[this.statusOfActivity(id)];
  }

  protected kindLabel(kind: ActivityKind): string {
    return ACTIVITY_KIND_LABELS[kind];
  }

  protected levelText(level: PositiveLevel): string {
    return levelLabel(level);
  }

  protected minutes(value: number): string {
    return formatMinutes(value);
  }

  protected competencyName(id: string): string {
    return this.learning.catalog()?.competencyById.get(id)?.name ?? id;
  }

  protected reset(): void {
    this.keyword.set('');
    this.specialty.set('');
    this.kind.set('');
    this.level.set('');
    this.myStatus.set('');
  }
}
