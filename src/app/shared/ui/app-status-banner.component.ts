import { Component, computed, inject } from '@angular/core';
import { AppUpdateService } from '../../platform/browser/app-update.service';
import { DevPathDatabase } from '../../platform/storage/dev-path-database';
import { IconComponent } from './icon.component';

interface StatusMessage {
  tone: 'info' | 'warning';
  text: string;
  action?: { label: string; run: () => void };
}

/** App-wide notices: a new version is ready, or the local database needs a reload. */
@Component({
  selector: 'app-status-banner',
  imports: [IconComponent],
  template: `
    <div class="status-region" aria-live="polite">
      @if (message(); as message) {
        <div class="status-banner" [class.warning]="message.tone === 'warning'">
          <app-icon [name]="message.tone === 'warning' ? 'alert' : 'spark'" [size]="18" />
          <p>{{ message.text }}</p>
          @if (message.action; as action) {
            <button type="button" class="button primary" (click)="action.run()">
              {{ action.label }}
            </button>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .status-banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-3);
      margin-bottom: var(--space-5);
      padding: var(--space-3) var(--space-4);
      border: 1px solid color-mix(in srgb, var(--highlight) 45%, transparent);
      border-radius: var(--radius);
      background: var(--highlight-soft);
      color: var(--text);
    }

    .status-banner.warning {
      border-color: color-mix(in srgb, var(--warning) 50%, transparent);
      background: var(--warning-soft);
    }

    .status-banner p {
      flex: 1 1 16rem;
      margin: 0;
      font-weight: 600;
    }
  `,
})
export class AppStatusBannerComponent {
  private readonly updates = inject(AppUpdateService);
  private readonly database = inject(DevPathDatabase);

  protected readonly message = computed<StatusMessage | null>(() => {
    const reload = { label: 'Recarrega', run: () => this.updates.reload() };
    switch (this.database.connectionIssue()) {
      case 'outdated':
        return {
          tone: 'warning',
          text: 'Les dades s’han actualitzat des d’una altra pestanya. Recarrega aquesta pestanya per continuar.',
          action: reload,
        };
      case 'blocked':
        return {
          tone: 'warning',
          text: 'Tanca les altres pestanyes de DevPath Academy per acabar d’actualitzar les dades locals.',
        };
    }
    if (this.updates.unrecoverable()) {
      return {
        tone: 'warning',
        text: 'La còpia local de l’aplicació s’ha fet malbé. Recarrega la pàgina per recuperar-la; les teves dades no es perden.',
        action: reload,
      };
    }
    if (this.updates.updateReady()) {
      return {
        tone: 'info',
        text: 'Hi ha una nova versió de DevPath Academy disponible. Les teves dades es conserven.',
        action: { label: 'Actualitza ara', run: () => void this.updates.applyUpdate() },
      };
    }
    return null;
  });
}
