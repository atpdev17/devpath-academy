import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  RESOURCE_COSTS,
  RESOURCE_TYPES,
  ResourceCost,
  ResourceType,
} from '../../../domain/content-model';
import { RESOURCE_STATUSES, ResourceStatus } from '../../../domain/learner-model';
import { PositiveLevel } from '../../../domain/levels';
import {
  CustomResourceInput,
  LearningRepository,
} from '../../../platform/learning/learning.repository';
import { LearningService, ResourceView } from '../../../platform/learning/learning.service';
import {
  AVAILABILITY_LABELS,
  COST_LABELS,
  languageLabel,
  levelLabel,
  RESOURCE_STATUS_LABELS,
  TYPE_LABELS,
} from '../../../shared/labels';
import { LearningStateComponent } from '../../../shared/ui/learning-state.component';

function splitList(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

import { IconComponent } from '../../../shared/ui/icon.component';

@Component({
  selector: 'app-resources-page',
  imports: [FormsModule, RouterLink, LearningStateComponent, IconComponent],
  templateUrl: './resources.page.html',
  styles: `
    .multi {
      min-height: 7rem;
    }

    .resource-list {
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 24rem), 1fr));
      align-items: start;
    }

    .resource-list h3 app-icon {
      margin-left: 0.2rem;
      color: var(--muted);
      vertical-align: -1px;
    }

    .resource-provider {
      color: var(--highlight-strong) !important;
      font-size: var(--text-xs) !important;
      font-weight: 600;
    }

    .resource-facts {
      display: grid;
      gap: 0.35rem;
      margin: 0;
      border-top: 1px solid var(--border);
      padding-top: var(--space-3);
      font-size: var(--text-xs);
      line-height: 1.5;
    }

    .resource-facts div {
      display: grid;
      grid-template-columns: 6.5rem minmax(0, 1fr);
      gap: var(--space-2);
    }

    .resource-facts dt {
      color: var(--subtle);
      font-weight: 600;
    }

    .resource-facts dd {
      margin: 0;
      color: var(--muted);
    }

    .resource-competencies a {
      text-decoration: none;
    }

    .resource-competencies a:hover {
      text-decoration: underline;
    }

    .resource-footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      margin-top: auto;
      border-top: 1px solid var(--border);
      padding-top: var(--space-3);
    }

    .resource-footer > .cluster {
      justify-content: flex-end;
    }

    .resource-footer .button {
      min-height: 2.1rem;
      padding: 0.3rem 0.8rem;
    }

    .resource-footer [role='alert'] {
      flex: 1 1 100%;
      color: var(--danger);
      font-size: var(--text-xs);
    }

    .resource-status {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      margin: 0;
    }

    .resource-status label {
      color: var(--muted);
      font-size: var(--text-xs);
    }

    .resource-status select {
      width: auto;
      min-height: 2.2rem;
      padding-block: 0.3rem;
    }

    .resource-filters {
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 10.5rem), 1fr));
      gap: var(--space-3);
      padding: var(--space-3) var(--space-4);
    }

    .resource-filters .search-field {
      grid-column: 1 / -1;
    }

    .result-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      border-radius: var(--radius-sm);
      background: var(--surface-sunken);
      padding: var(--space-1) var(--space-3);
    }

    .result-bar p {
      color: var(--muted);
      font-size: var(--text-sm);
    }

    .result-bar .button {
      min-height: 2rem;
      padding: 0.2rem 0.75rem;
    }

    .custom-form {
      display: grid;
      grid-auto-flow: dense;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: start;
      gap: 0 var(--space-4);
      margin-inline: 0;
      max-width: 48rem;
    }

    .custom-form .wide {
      grid-column: 1 / -1;
    }

    .custom-form .form-actions {
      margin-top: var(--space-2);
    }

    @media (max-width: 40rem) {
      .custom-form {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class ResourcesPage {
  protected readonly learning = inject(LearningService);
  private readonly repository = inject(LearningRepository);

  protected readonly costLabels = COST_LABELS;
  protected readonly typeLabels = TYPE_LABELS;
  protected readonly availabilityLabels = AVAILABILITY_LABELS;
  protected readonly statusLabels = RESOURCE_STATUS_LABELS;
  protected readonly statuses = RESOURCE_STATUSES;
  protected readonly costs = RESOURCE_COSTS;
  protected readonly types = RESOURCE_TYPES;
  protected readonly levels: PositiveLevel[] = [1, 2, 3, 4];
  protected readonly languageLabel = languageLabel;
  protected readonly levelLabel = levelLabel;

  // Filters
  protected readonly keyword = signal('');
  protected readonly specialty = signal('');
  protected readonly level = signal('');
  protected readonly cost = signal('');
  protected readonly language = signal('');
  protected readonly type = signal('');
  protected readonly myStatus = signal('');
  protected readonly competency = signal('');

  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly success = signal('');

  // Custom resource form
  protected readonly editingId = signal<string | null>(null);
  protected readonly formTitle = signal('');
  protected readonly formDescription = signal('');
  protected readonly formUrl = signal('');
  protected readonly formProvider = signal('');
  protected readonly formSpecialties = signal<string[]>([]);
  protected readonly formTopics = signal('');
  protected readonly formLevel = signal<string>('1');
  protected readonly formLanguages = signal('ca');
  protected readonly formType = signal<ResourceType>('documentation');
  protected readonly formCost = signal<ResourceCost>('free');
  protected readonly formCompetencies = signal<string[]>([]);
  protected readonly formError = signal('');
  protected readonly confirmDeleteId = signal<string | null>(null);

  private readonly progressById = computed(
    () =>
      new Map(
        this.learning
          .snapshot()
          .resourceProgress.map((progress) => [progress.resourceId, progress]),
      ),
  );

  protected readonly allLanguages = computed(() =>
    [...new Set(this.learning.resources().flatMap((resource) => resource.languages))].sort(),
  );

  protected readonly filtered = computed(() => {
    const keyword = this.keyword().trim().toLowerCase();
    const specialty = this.specialty();
    const level = this.level();
    const cost = this.cost();
    const language = this.language();
    const type = this.type();
    const status = this.myStatus();
    const competency = this.competency();
    return this.learning.resources().filter((resource) => {
      if (
        keyword &&
        ![resource.title, resource.description, resource.provider, ...resource.topics].some(
          (text) => text.toLowerCase().includes(keyword),
        )
      ) {
        return false;
      }
      return (
        (!specialty || resource.specialtyIds.includes(specialty)) &&
        (!level || resource.level === Number(level)) &&
        (!cost || resource.cost === cost) &&
        (!language || resource.languages.includes(language)) &&
        (!type || resource.type === type) &&
        (!status || this.statusOf(resource.id) === status) &&
        (!competency || resource.competencyIds.includes(competency))
      );
    });
  });

  protected readonly hasFilters = computed(
    () =>
      !!(
        this.keyword() ||
        this.specialty() ||
        this.level() ||
        this.cost() ||
        this.language() ||
        this.type() ||
        this.myStatus() ||
        this.competency()
      ),
  );

  protected statusOf(resourceId: string): ResourceStatus {
    return this.progressById().get(resourceId)?.status ?? 'pending';
  }

  protected competencyName(id: string): string {
    return this.learning.catalog()?.competencyById.get(id)?.name ?? id;
  }

  protected clearFilters(): void {
    this.keyword.set('');
    this.specialty.set('');
    this.level.set('');
    this.cost.set('');
    this.language.set('');
    this.type.set('');
    this.myStatus.set('');
    this.competency.set('');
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

  protected setStatus(resource: ResourceView, value: string): Promise<boolean> {
    const status = value as ResourceStatus;
    return this.run(
      () => this.repository.setResourceStatus(resource, status),
      status === 'completed'
        ? `«${resource.title}» marcat com a completat. Queda registrat com a consultat; no verifica cap competència.`
        : `Estat de «${resource.title}»: ${RESOURCE_STATUS_LABELS[status].toLowerCase()}.`,
    );
  }

  protected startEdit(resource: ResourceView): void {
    this.editingId.set(resource.id);
    this.formTitle.set(resource.title);
    this.formDescription.set(resource.description);
    this.formUrl.set(resource.url);
    this.formProvider.set(resource.provider);
    this.formSpecialties.set([...resource.specialtyIds]);
    this.formTopics.set(resource.topics.join(', '));
    this.formLevel.set(String(resource.level));
    this.formLanguages.set(resource.languages.join(', '));
    this.formType.set(resource.type);
    this.formCost.set(resource.cost);
    this.formCompetencies.set([...resource.competencyIds]);
    this.formError.set('');
  }

  protected resetForm(): void {
    this.editingId.set(null);
    this.formTitle.set('');
    this.formDescription.set('');
    this.formUrl.set('');
    this.formProvider.set('');
    this.formSpecialties.set([]);
    this.formTopics.set('');
    this.formLevel.set('1');
    this.formLanguages.set('ca');
    this.formType.set('documentation');
    this.formCost.set('free');
    this.formCompetencies.set([]);
    this.formError.set('');
  }

  protected async saveCustom(): Promise<void> {
    this.formError.set('');
    if (!this.formTitle().trim()) {
      this.formError.set('Indica un títol.');
      return;
    }
    if (!/^https?:\/\//i.test(this.formUrl().trim())) {
      this.formError.set('L’enllaç ha de començar per http:// o https://.');
      return;
    }
    const languages = splitList(this.formLanguages());
    if (languages.length === 0) {
      this.formError.set('Indica almenys un idioma (per exemple, ca, es, en).');
      return;
    }
    const input: CustomResourceInput = {
      title: this.formTitle(),
      description: this.formDescription(),
      url: this.formUrl(),
      provider: this.formProvider(),
      specialtyIds: this.formSpecialties(),
      topics: splitList(this.formTopics()),
      level: Number(this.formLevel()) as PositiveLevel,
      languages,
      type: this.formType(),
      cost: this.formCost(),
      competencyIds: this.formCompetencies(),
    };
    const id = this.editingId();
    const ok = await this.run(
      () =>
        id
          ? this.repository.updateCustomResource(id, input)
          : this.repository.addCustomResource(input),
      id ? 'Recurs actualitzat.' : 'Recurs afegit.',
    );
    if (ok) {
      this.resetForm();
    }
  }

  protected async deleteCustom(resource: ResourceView): Promise<void> {
    const ok = await this.run(
      () => this.repository.deleteCustomResource(resource.id),
      `Recurs «${resource.title}» eliminat. L’historial de progrés es conserva.`,
    );
    if (ok) {
      this.confirmDeleteId.set(null);
      if (this.editingId() === resource.id) {
        this.resetForm();
      }
    }
  }
}
