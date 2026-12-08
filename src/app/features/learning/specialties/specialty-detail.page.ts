import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LearningService } from '../../../platform/learning/learning.service';
import { levelLabel } from '../../../shared/labels';
import { LearningStateComponent } from '../../../shared/ui/learning-state.component';
import { LevelMeterComponent } from '../../../shared/ui/level-meter.component';

@Component({
  selector: 'app-specialty-detail-page',
  imports: [RouterLink, LearningStateComponent, LevelMeterComponent],
  template: `
    <app-learning-state>
      @if (specialty(); as specialty) {
        <div class="page-header">
          <div>
            <p class="eyebrow">Especialitat</p>
            <h1>{{ specialty.name }}</h1>
            <p>{{ specialty.description }}</p>
          </div>
        </div>
        @for (notice of specialty.notices; track notice) {
          <div class="callout">
            <p>{{ notice }}</p>
          </div>
        }
        @for (area of areas(); track area.id) {
          <section class="stack" [attr.aria-labelledby]="'area-' + area.id">
            <h2 [id]="'area-' + area.id" class="section-title">{{ area.name }}</h2>
            <p class="muted">{{ area.description }}</p>
            @if (area.items.length === 0) {
              <p class="muted">Aquesta àrea encara no té competències.</p>
            } @else {
              <ul class="item-list">
                @for (item of area.items; track item.competency.id) {
                  <li class="item">
                    <div class="item-header">
                      <h3>
                        <a class="text-link" [routerLink]="['/competencies', item.competency.id]">
                          {{ item.competency.name }}
                        </a>
                      </h3>
                      <app-level-meter
                        [verified]="item.status.verifiedLevel"
                        [declared]="item.status.declaredLevel"
                      />
                    </div>
                    <div class="cluster">
                      <span class="chip">Nivell {{ label(item.competency.level) }}</span>
                      <span class="chip">
                        Verificat: {{ item.status.verifiedLevel }} · Declarat:
                        {{ item.status.declaredLevel }}
                      </span>
                      @if (item.status.needsReview) {
                        <span class="chip warning">Cal repassar</span>
                      }
                      @if (item.status.declaredAboveVerified) {
                        <span class="chip warning">Declarat per sobre del verificat</span>
                      }
                    </div>
                  </li>
                }
              </ul>
            }
          </section>
        } @empty {
          <div class="empty-state"><p>Aquesta especialitat encara no té àrees.</p></div>
        }
      } @else {
        <div class="empty-state">
          <h1>Especialitat no trobada</h1>
          <p>L’especialitat no existeix o encara no està disponible.</p>
          <a class="button primary" routerLink="/specialties">Torna a les especialitats</a>
        </div>
      }
    </app-learning-state>
  `,
})
export class SpecialtyDetailPage {
  readonly specialtyId = input.required<string>();
  private readonly learning = inject(LearningService);
  protected readonly label = levelLabel;

  protected readonly specialty = computed(() => {
    const found = this.learning.catalog()?.specialtyById.get(this.specialtyId()) ?? null;
    return found && found.status === 'active' ? found : null;
  });

  protected readonly areas = computed(() => {
    const catalog = this.learning.catalog();
    const specialty = this.specialty();
    if (!catalog || !specialty) {
      return [];
    }
    return specialty.areas.map((area) => ({
      ...area,
      items: catalog.competencies
        .filter((item) => item.specialtyId === specialty.id && item.areaId === area.id)
        .map((competency) => ({ competency, status: this.learning.statusOf(competency.id) })),
    }));
  });
}
