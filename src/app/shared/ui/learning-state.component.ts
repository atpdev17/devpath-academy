import { Component, inject } from '@angular/core';
import { LearningService } from '../../platform/learning/learning.service';

/**
 * Shows loading and error states for pages that need the content catalogue and the
 * learner's data. The projected content is rendered only when both are ready.
 */
@Component({
  selector: 'app-learning-state',
  template: `
    @if (learning.catalogState(); as state) {
      @if (state.status === 'error') {
        <div class="notice error" role="alert">
          <strong>No s’ha pogut carregar el contingut educatiu.</strong>
          <p>{{ state.message }}</p>
          <button class="button secondary" type="button" (click)="retry()">
            Torna-ho a provar
          </button>
        </div>
      } @else if (learning.storageError()) {
        <div class="notice error" role="alert">
          No s’han pogut llegir les dades locals. Comprova que el navegador permet IndexedDB.
        </div>
      } @else if (!learning.ready()) {
        <div class="loading-state" role="status" aria-live="polite">
          <span class="spinner" aria-hidden="true"></span>
          Carregant el contingut…
        </div>
      } @else {
        <ng-content />
      }
    }
  `,
})
export class LearningStateComponent {
  protected readonly learning = inject(LearningService);

  protected retry(): void {
    void this.learning.reloadCatalog();
  }
}
