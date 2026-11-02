import { Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BackupInspection, BackupService } from '../../../platform/backup/backup.service';
import {
  BrowserStorageService,
  BrowserStorageStatus,
} from '../../../platform/browser/browser-storage.service';
import { formatBytes } from '../../../shared/format-bytes';

@Component({
  selector: 'app-data-management-page',
  imports: [FormsModule],
  templateUrl: './data-management.page.html',
})
export class DataManagementPage implements OnInit {
  private readonly browserStorage = inject(BrowserStorageService);
  private readonly backups = inject(BackupService);
  private readonly fileInput = viewChild<ElementRef<HTMLInputElement>>('backupFileInput');

  protected readonly storage = signal<BrowserStorageStatus | null>(null);
  protected selectedFile: File | null = null;
  protected inspection: BackupInspection | null = null;
  protected restoreConfirmed = false;
  protected busy = false;
  protected errorMessage = '';
  protected successMessage = '';
  protected readonly formatBytes = formatBytes;

  async ngOnInit(): Promise<void> {
    await this.refreshStorage();
  }

  protected async requestPersistence(): Promise<void> {
    this.clearMessages();
    const result = await this.browserStorage.requestPersistence();
    this.successMessage =
      result === true
        ? 'El navegador ha concedit emmagatzematge persistent.'
        : result === false
          ? 'El navegador no ha concedit emmagatzematge persistent.'
          : 'Aquest navegador no permet sol·licitar persistència.';
    await this.refreshStorage();
  }

  protected async exportBackup(): Promise<void> {
    this.busy = true;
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
      this.successMessage = `Backup generat: ${backup.fileName} (${formatBytes(backup.size)}).`;
    } catch (error) {
      this.errorMessage = this.errorText(error, 'No s’ha pogut generar el backup.');
    } finally {
      this.busy = false;
    }
  }

  protected async selectFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    this.selectedFile = input.files?.item(0) ?? null;
    this.inspection = null;
    this.restoreConfirmed = false;
    this.clearMessages();
    if (!this.selectedFile) {
      return;
    }
    this.busy = true;
    try {
      this.inspection = await this.backups.inspectBackup(this.selectedFile, this.selectedFile.name);
      this.successMessage = 'Backup inspeccionat. Revisa el resum abans de confirmar.';
    } catch (error) {
      this.errorMessage = this.errorText(error, 'El backup seleccionat no és vàlid.');
    } finally {
      this.busy = false;
    }
  }

  protected async restoreBackup(): Promise<void> {
    if (!this.selectedFile || !this.inspection || !this.restoreConfirmed) {
      return;
    }
    this.busy = true;
    this.clearMessages();
    try {
      await this.backups.restoreBackup(this.selectedFile, this.selectedFile.name);
      this.selectedFile = null;
      this.inspection = null;
      this.restoreConfirmed = false;
      const fileInput = this.fileInput();
      if (fileInput) {
        fileInput.nativeElement.value = '';
      }
      this.successMessage = 'Backup restaurat correctament. Les dades locals s’han actualitzat.';
      await this.refreshStorage();
    } catch (error) {
      this.errorMessage = this.errorText(error, 'No s’ha pogut restaurar el backup.');
    } finally {
      this.busy = false;
    }
  }

  private async refreshStorage(): Promise<void> {
    this.storage.set(await this.browserStorage.getStatus());
  }

  private clearMessages(): void {
    this.errorMessage = '';
    this.successMessage = '';
  }

  private errorText(error: unknown, fallback: string): string {
    return error instanceof Error ? error.message : fallback;
  }
}
