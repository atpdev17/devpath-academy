import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IconComponent } from '../../shared/ui/icon.component';
import { ProfileRepository } from '../../platform/storage/profile.repository';

@Component({
  selector: 'app-developer-profile-page',
  imports: [FormsModule, IconComponent],
  templateUrl: './developer-profile.page.html',
  styles: `
    .profile-layout {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 20rem;
      gap: var(--space-5);
      align-items: start;
      max-width: var(--content-width);
      margin-inline: auto;
    }

    .profile-layout .form-card {
      max-width: none;
      margin: 0;
    }

    .profile-form {
      max-width: 32rem;
    }

    .privacy-card {
      display: grid;
      gap: var(--space-3);
      background: var(--surface-sunken);
      box-shadow: none;
    }

    .privacy-card .card-heading {
      margin: 0;
    }

    .privacy-card ul {
      display: grid;
      gap: var(--space-2);
      margin: 0;
      padding: 0;
      color: var(--muted);
      font-size: var(--text-sm);
      list-style: none;
    }

    .privacy-card li {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
    }

    .privacy-card li app-icon {
      margin-top: 0.15rem;
      color: var(--success);
    }

    @media (max-width: 960px) {
      .profile-layout {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class DeveloperProfilePage implements OnInit {
  private readonly repository = inject(ProfileRepository);

  protected readonly displayName = signal('');
  protected readonly timeZone = signal(this.detectTimeZone());
  protected readonly saving = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly successMessage = signal('');
  protected readonly hasProfile = signal(false);

  async ngOnInit(): Promise<void> {
    const profile = await this.repository.getPrimary();
    if (profile) {
      this.displayName.set(profile.displayName);
      this.timeZone.set(profile.timeZone);
      this.hasProfile.set(true);
    }
  }

  protected async save(): Promise<void> {
    this.saving.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');
    try {
      await this.repository.savePrimary({
        displayName: this.displayName(),
        timeZone: this.timeZone(),
        onboardingCompleted: true,
      });
      this.hasProfile.set(true);
      this.successMessage.set('El perfil s’ha desat localment.');
    } catch (error) {
      this.errorMessage.set(
        error instanceof Error ? error.message : 'No s’ha pogut desar el perfil.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  private detectTimeZone(): string {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  }
}
