import { Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BackupInspection, BackupService } from '../../../platform/backup/backup.service';
import {
  BrowserStorageService,
  BrowserStorageStatus,
} from '../../../platform/browser/browser-storage.service';
import { formatBytes } from '../../../shared/format-bytes';
import { IconComponent } from '../../../shared/ui/icon.component';

@Component({
  selector: 'app-data-management-page',
  imports: [FormsModule, IconComponent],
  templateUrl: './data-management.page.html',
  styles: `
    .data-grid .card {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
    }

    .data-grid .card > .card-heading {
      align-self: stretch;
    }

    .data-grid .details-list {
      align-self: stretch;
      margin-bottom: var(--space-4);
    }

    .data-grid .card > p {
      margin-bottom: var(--space-4);
    }

    .data-grid .card > .button {
      margin-top: auto;
    }

    .restore-card {
      border-color: color-mix(in srgb, var(--danger) 35%, var(--border));
    }

    .restore-step {
      display: grid;
      grid-template-columns: 1.9rem minmax(0, 1fr);
      gap: var(--space-3);
      align-items: start;
    }

    .restore-step + .restore-step {
      margin-top: var(--space-5);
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

    .restore-step.danger .step-number {
      border-color: transparent;
      background: var(--danger-soft);
      color: var(--danger);
    }

    .restore-step .backup-summary {
      border-top: 0;
      margin-top: 0;
      padding-top: 0;
    }

    .restore-step .field {
      margin-bottom: 0;
    }

    .danger-zone {
      display: grid;
      gap: var(--space-3);
      border: 1px solid color-mix(in srgb, var(--danger) 45%, transparent);
      border-radius: var(--radius);
      background: var(--danger-soft);
      padding: var(--space-4);
    }

    .danger-zone .confirmation {
      margin: 0;
      color: var(--text);
    }

    .danger-zone .button {
      justify-self: start;
    }

    @media (max-width: 760px) {
      .restore-step {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class DataManagementPage implements OnInit {
  private readonly browserStorage = inject(BrowserStorageService);
  private readonly backups = inject(BackupService);
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('backupFileInput');

  protected readonly storage = signal<BrowserStorageStatus | null>(null);
  protected readonly selectedFile = signal<File | null>(null);
  protected readonly inspection = signal<BackupInspection | null>(null);
  protected readonly restoreConfirmed = signal(false);
  protected readonly busy = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly formatBytes = formatBytes;

  async ngOnInit(): Promise<void> {
    await this.refreshStorage();
  }

  protected async requestPersistence(): Promise<void> {
    this.clearMessages();
    const result = await this.browserStorage.requestPersistence();
    this.successMessage.set(
      result === true
        ? 'El navegador ha concedit emmagatzematge persistent.'
        : result === false
          ? 'El navegador no ha concedit emmagatzematge persistent.'
          : 'Aquest navegador no permet sol·licitar persistència.',
    );
    await this.refreshStorage();
  }

  protected async exportBackup(): Promise<void> {
    this.busy.set(true);
    this.clearMessages();
    try {
      const backup = await this.backups.exportBackup();
      const url = URL.createObjectURL(backup.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = backup.fileName;
      document.body.append(anchor);
      try {
        anchor.click();
      } finally {
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 0);
      }
      this.successMessage.set(`Backup generat: ${backup.fileName} (${formatBytes(backup.size)}).`);
    } catch (error) {
      this.errorMessage.set(this.errorText(error, 'No s’ha pogut generar el backup.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected async selectFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.item(0) ?? null;
    this.selectedFile.set(file);
    this.inspection.set(null);
    this.restoreConfirmed.set(false);
    this.clearMessages();
    if (!file) {
      return;
    }
    this.busy.set(true);
    try {
      this.inspection.set(await this.backups.inspectBackup(file, file.name));
      this.successMessage.set('Backup inspeccionat. Revisa el resum abans de confirmar.');
    } catch (error) {
      this.errorMessage.set(this.errorText(error, 'El backup seleccionat no és vàlid.'));
    } finally {
      this.busy.set(false);
    }
  }

  protected async restoreBackup(): Promise<void> {
    const file = this.selectedFile();
    if (!file || !this.inspection() || !this.restoreConfirmed()) {
      return;
    }
    this.busy.set(true);
    this.clearMessages();
    try {
      await this.backups.restoreBackup(file, file.name);
      this.selectedFile.set(null);
      this.inspection.set(null);
      this.restoreConfirmed.set(false);
      const fileInput = this.fileInput();
      if (fileInput) {
        fileInput.nativeElement.value = '';
      }
      this.successMessage.set('Backup restaurat correctament. Les dades locals s’han actualitzat.');
      await this.refreshStorage();
    } catch (error) {
      this.errorMessage.set(this.errorText(error, 'No s’ha pogut restaurar el backup.'));
    } finally {
      this.busy.set(false);
    }
  }

  private async refreshStorage(): Promise<void> {
    this.storage.set(await this.browserStorage.getStatus());
  }

  private clearMessages(): void {
    this.errorMessage.set('');
    this.successMessage.set('');
  }

  private errorText(error: unknown, fallback: string): string {
    return error instanceof Error ? error.message : fallback;
  }
}
