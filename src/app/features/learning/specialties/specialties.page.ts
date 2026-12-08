import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LearningService } from '../../../platform/learning/learning.service';
import { IconComponent } from '../../../shared/ui/icon.component';
import { LearningStateComponent } from '../../../shared/ui/learning-state.component';

@Component({
  selector: 'app-specialties-page',
  imports: [RouterLink, IconComponent, LearningStateComponent],
  styleUrl: './specialties.page.scss',
  template: `
    <div class="page-header">
      <div>
        <p class="eyebrow">Catàleg</p>
        <h1>Especialitats</h1>
        <p>Camps de coneixement disponibles i els que estan previstos.</p>
      </div>
    </div>
    <app-learning-state>
      @if (cards().length === 0) {
        <div class="empty-state"><p>El catàleg no conté cap especialitat.</p></div>
      } @else {
        <div class="catalog">
          @for (card of cards(); track card.specialty.id) {
            <article
              class="card stack specialty-card"
              [class.planned]="card.specialty.status === 'planned'"
            >
              <div class="card-heading">
                <span class="icon-tile" [class.highlight]="card.specialty.status === 'active'">
                  <app-icon name="specialties" [size]="18" />
                </span>
                <h2>{{ card.specialty.name }}</h2>
                @if (card.specialty.status === 'planned') {
                  <span class="chip">Properament</span>
                }
              </div>
              <p>{{ card.specialty.description }}</p>
              @if (card.specialty.status === 'active') {
                <div class="counts">
                  <span class="stat"
                    ><strong>{{ card.areas }}</strong
                    ><span>àrees</span></span
                  >
                  <span class="stat">
                    <strong>{{ card.competencies }}</strong
                    ><span>competències</span>
                  </span>
                  <span class="stat">
                    <strong>{{ card.verified }}</strong
                    ><span>verificades</span>
                  </span>
                </div>
              }
              @for (notice of card.specialty.notices; track notice) {
                <div class="callout">
                  <p>{{ notice }}</p>
                </div>
              }
              @if (card.specialty.status === 'active') {
                <a class="text-link card-link" [routerLink]="['/specialties', card.specialty.id]">
                  Veure competències
                  <app-icon name="arrow" [size]="16" />
                </a>
              }
            </article>
          }
        </div>
      }
    </app-learning-state>
  `,
})
export class SpecialtiesPage {
  private readonly learning = inject(LearningService);

  protected readonly cards = computed(() => {
    const catalog = this.learning.catalog();
    if (!catalog) {
      return [];
    }
    return catalog.specialties.map((specialty) => {
      const competencies = catalog.competencies.filter((item) => item.specialtyId === specialty.id);
      return {
        specialty,
        areas: specialty.areas.length,
        competencies: competencies.length,
        verified: competencies.filter((item) => this.learning.statusOf(item.id).verifiedLevel >= 1)
          .length,
      };
    });
  });
}
