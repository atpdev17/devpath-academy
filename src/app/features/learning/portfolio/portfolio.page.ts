import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PortfolioProject } from '../../../domain/learner-model';
import { PositiveLevel, levelName } from '../../../domain/levels';
import { LearningRepository } from '../../../platform/learning/learning.repository';
import { LearningService } from '../../../platform/learning/learning.service';
import { PROJECT_STATUS_LABELS } from '../../../shared/labels';
import { IconComponent } from '../../../shared/ui/icon.component';
import { LearningStateComponent } from '../../../shared/ui/learning-state.component';

@Component({
  selector: 'app-portfolio-page',
  imports: [FormsModule, IconComponent, RouterLink, LearningStateComponent],
  template: `
    <header class="page-header">
      <div>
        <p class="eyebrow">Portafolis</p>
        <h1>Els meus projectes</h1>
        <p>
          Un projecte només compta com a evidència si té un enllaç públic (repositori o resultat) i
          una reflexió escrita per tu sobre què has après.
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

      @if (formOpen()) {
        <form
          class="card form-card project-form"
          (submit)="$event.preventDefault(); save()"
          aria-labelledby="form-title"
        >
          <h2 id="form-title" class="card-heading">
            <span class="icon-tile"><app-icon name="portfolio" [size]="18" /></span>
            {{ editingId() ? 'Edita el projecte' : 'Nou projecte' }}
          </h2>
          <div class="field">
            <label for="p-title">Títol</label>
            <input id="p-title" type="text" [(ngModel)]="title" name="title" required />
          </div>
          <div class="field">
            <label for="p-desc">Descripció</label>
            <textarea id="p-desc" rows="4" [(ngModel)]="description" name="description"></textarea>
          </div>
          <div class="field">
            <label for="p-tech">Tecnologies</label>
            <input id="p-tech" type="text" [(ngModel)]="technologies" name="technologies" />
            <p class="field-help">Separades per comes.</p>
          </div>
          <div class="field">
            <label for="p-comp">Competències</label>
            <select id="p-comp" multiple size="8" [(ngModel)]="competencyIds" name="competencies">
              @for (group of competencyGroups(); track group.id) {
                <optgroup [label]="group.name">
                  @for (c of group.competencies; track c.id) {
                    <option [value]="c.id">{{ c.name }}</option>
                  }
                </optgroup>
              }
            </select>
            <p class="field-help">Mantén Ctrl o Maj per seleccionar-ne diverses.</p>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="p-repo">URL del repositori</label>
              <input
                id="p-repo"
                type="url"
                inputmode="url"
                [(ngModel)]="repositoryUrl"
                name="repo"
              />
            </div>
            <div class="field">
              <label for="p-result">URL del resultat</label>
              <input
                id="p-result"
                type="url"
                inputmode="url"
                [(ngModel)]="resultUrl"
                name="result"
              />
            </div>
          </div>
          <div class="form-actions">
            <button class="button primary" type="submit" [disabled]="busy()">Desa</button>
            <button class="button secondary" type="button" (click)="closeForm()">Cancel·la</button>
          </div>
        </form>
      }

      <section class="stack" aria-labelledby="list-title">
        <div class="list-header">
          <h2 id="list-title" class="section-title">Projectes</h2>
          @if (!formOpen()) {
            <button class="button primary" type="button" (click)="newProject()">
              Nou projecte
            </button>
          }
        </div>

        @if (projects().length === 0) {
          <div class="empty-state">
            <span class="icon-tile highlight"><app-icon name="portfolio" [size]="20" /></span>
            <p>Encara no tens cap projecte al portafolis.</p>
            <a class="button secondary" routerLink="/practice">Busca un projecte a la pràctica</a>
          </div>
        } @else {
          <ul class="item-list project-grid">
            @for (project of projects(); track project.id) {
              <li class="item project-card" [class.wide]="completingId() === project.id">
                <div class="item-header">
                  <h3>{{ project.title }}</h3>
                  <span
                    class="chip"
                    [class.success]="project.status === 'completed'"
                    [class.warning]="project.status === 'in-progress'"
                    >{{ statusLabels[project.status] }}</span
                  >
                </div>
                <p class="prose description">{{ project.description }}</p>
                @if (project.technologies.length > 0) {
                  <p class="cluster tech">
                    @for (tech of project.technologies; track tech) {
                      <span class="chip accent">{{ tech }}</span>
                    }
                  </p>
                }
                <p class="cluster comps">
                  @for (id of project.competencyIds; track id) {
                    <a class="chip" [routerLink]="['/competencies', id]">{{
                      competencyName(id)
                    }}</a>
                  }
                </p>
                <p class="cluster links">
                  @if (project.repositoryUrl) {
                    <a
                      class="text-link"
                      [href]="project.repositoryUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      ><app-icon name="external" [size]="14" /> Repositori</a
                    >
                  }
                  @if (project.resultUrl) {
                    <a
                      class="text-link"
                      [href]="project.resultUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      ><app-icon name="external" [size]="14" /> Resultat</a
                    >
                  }
                  @if (!project.repositoryUrl && !project.resultUrl) {
                    <span class="muted"
                      >Sense enllaç públic: encara no pot comptar com a evidència.</span
                    >
                  }
                </p>
                @if (project.reflection) {
                  <h4>Reflexió</h4>
                  <p class="prose reflection">{{ project.reflection }}</p>
                }
                <div class="cluster card-actions">
                  <button
                    class="button secondary"
                    type="button"
                    [disabled]="busy()"
                    (click)="edit(project)"
                  >
                    Edita
                  </button>
                  @if (project.status !== 'completed') {
                    <button
                      class="button secondary"
                      type="button"
                      [disabled]="busy() || project.status === 'planned'"
                      (click)="setStatus(project, 'planned')"
                    >
                      Planificat
                    </button>
                    <button
                      class="button secondary"
                      type="button"
                      [disabled]="busy() || project.status === 'in-progress'"
                      (click)="setStatus(project, 'in-progress')"
                    >
                      En curs
                    </button>
                    <button
                      class="button primary"
                      type="button"
                      [disabled]="busy()"
                      (click)="startComplete(project)"
                    >
                      Completa
                    </button>
                  }
                </div>

                @if (completingId() === project.id) {
                  <form
                    class="complete-form"
                    (submit)="$event.preventDefault(); complete(project)"
                    [attr.aria-label]="'Completa ' + project.title"
                  >
                    <p class="muted">
                      Cal un enllaç públic i una reflexió d’almenys 20 caràcters. Indica el nivell
                      que has demostrat de cada competència (sigues honest: s’usarà com a
                      evidència).
                    </p>
                    <div class="field">
                      <label for="reflection">Reflexió</label>
                      <textarea
                        id="reflection"
                        rows="5"
                        [(ngModel)]="reflection"
                        name="reflection"
                      ></textarea>
                    </div>
                    @for (id of project.competencyIds; track id) {
                      <div class="field">
                        <label [for]="'lvl-' + id"
                          >{{ competencyName(id) }}: nivell demostrat</label
                        >
                        <select
                          [id]="'lvl-' + id"
                          [ngModel]="levelOf(id)"
                          (ngModelChange)="setLevel(id, $event)"
                          [name]="'lvl-' + id"
                        >
                          @for (l of levels; track l) {
                            <option [value]="l">{{ l }} · {{ levelText(l) }}</option>
                          }
                        </select>
                      </div>
                    }
                    <div class="form-actions">
                      <button class="button primary" type="submit" [disabled]="busy()">
                        Completa el projecte
                      </button>
                      <button
                        class="button secondary"
                        type="button"
                        (click)="completingId.set(null)"
                      >
                        Cancel·la
                      </button>
                    </div>
                  </form>
                }
              </li>
            }
          </ul>
        }
      </section>
    </app-learning-state>
  `,
  styles: `
    .list-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
    }

    .list-header .section-title {
      margin: 0;
    }

    .project-grid {
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
      gap: var(--space-4);
      align-items: start;
    }

    .project-card {
      align-content: start;
      gap: var(--space-3);
    }

    .project-card.wide {
      grid-column: 1 / -1;
    }

    .project-card h4 {
      color: var(--muted);
      font-size: var(--text-xs);
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .project-card .description {
      color: var(--muted);
      font-size: var(--text-sm);
    }

    .reflection {
      border-left: 3px solid var(--accent);
      color: var(--muted);
      font-size: var(--text-sm);
      padding-left: var(--space-3);
    }

    .links {
      gap: var(--space-4);
    }

    .links .text-link {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
    }

    .card-actions {
      border-top: 1px solid var(--border);
      padding-top: var(--space-3);
    }

    .card-actions .button {
      min-height: 2.1rem;
      padding: 0.4rem 0.8rem;
    }

    .complete-form {
      display: grid;
      max-width: 44rem;
      gap: var(--space-2);
      border-top: 1px solid var(--border);
      padding-top: var(--space-4);
    }

    .project-form .card-heading {
      margin-bottom: var(--space-5);
    }

    .field-row {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0 var(--space-4);
    }

    .empty-state .icon-tile {
      width: 3rem;
      height: 3rem;
    }

    @media (max-width: 760px) {
      .field-row {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class PortfolioPage {
  private readonly learning = inject(LearningService);
  private readonly repository = inject(LearningRepository);

  protected readonly statusLabels = PROJECT_STATUS_LABELS;
  protected readonly levels: PositiveLevel[] = [1, 2, 3, 4];

  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');

  protected readonly formOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly title = signal('');
  protected readonly description = signal('');
  protected readonly technologies = signal('');
  protected readonly competencyIds = signal<string[]>([]);
  protected readonly repositoryUrl = signal('');
  protected readonly resultUrl = signal('');
  private editingActivityId: string | null = null;

  protected readonly completingId = signal<string | null>(null);
  protected readonly reflection = signal('');
  private readonly demonstrated = signal<Record<string, PositiveLevel>>({});

  protected readonly projects = computed(() =>
    [...this.learning.snapshot().projects].sort(
      (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
    ),
  );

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

  protected competencyName(id: string): string {
    return this.learning.catalog()?.competencyById.get(id)?.name ?? id;
  }

  protected levelText(level: PositiveLevel): string {
    return levelName(level);
  }

  protected levelOf(id: string): PositiveLevel {
    return this.demonstrated()[id] ?? 1;
  }

  protected setLevel(id: string, value: string | number): void {
    this.demonstrated.update((current) => ({ ...current, [id]: Number(value) as PositiveLevel }));
  }

  protected newProject(): void {
    this.resetForm();
    this.formOpen.set(true);
  }

  protected edit(project: PortfolioProject): void {
    this.editingId.set(project.id);
    this.editingActivityId = project.activityId;
    this.title.set(project.title);
    this.description.set(project.description);
    this.technologies.set(project.technologies.join(', '));
    this.competencyIds.set([...project.competencyIds]);
    this.repositoryUrl.set(project.repositoryUrl ?? '');
    this.resultUrl.set(project.resultUrl ?? '');
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    this.formOpen.set(false);
    this.resetForm();
  }

  protected startComplete(project: PortfolioProject): void {
    this.completingId.set(project.id);
    this.reflection.set(project.reflection);
    this.demonstrated.set(Object.fromEntries(project.competencyIds.map((id) => [id, 1 as const])));
  }

  protected save(): Promise<void> {
    return this.run(async () => {
      await this.repository.saveProject(this.editingId(), {
        activityId: this.editingActivityId,
        title: this.title(),
        description: this.description(),
        technologies: this.technologies()
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
        competencyIds: this.competencyIds(),
        repositoryUrl: this.repositoryUrl(),
        resultUrl: this.resultUrl(),
      });
      this.closeForm();
      this.message.set('Projecte desat.');
    });
  }

  protected setStatus(project: PortfolioProject, status: 'planned' | 'in-progress'): Promise<void> {
    return this.run(async () => {
      await this.repository.setProjectStatus(project.id, status);
      this.message.set('Estat actualitzat.');
    });
  }

  protected complete(project: PortfolioProject): Promise<void> {
    return this.run(async () => {
      await this.repository.completeProject(
        project.id,
        this.reflection(),
        project.competencyIds.map((competencyId) => ({
          competencyId,
          level: this.levelOf(competencyId),
        })),
      );
      this.completingId.set(null);
      this.message.set('Projecte completat i evidències registrades.');
    });
  }

  private resetForm(): void {
    this.editingId.set(null);
    this.editingActivityId = null;
    this.title.set('');
    this.description.set('');
    this.technologies.set('');
    this.competencyIds.set([]);
    this.repositoryUrl.set('');
    this.resultUrl.set('');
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
