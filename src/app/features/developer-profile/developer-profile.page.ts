import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ProfileRepository } from '../../platform/storage/profile.repository';

@Component({
  selector: 'app-developer-profile-page',
  imports: [FormsModule],
  templateUrl: './developer-profile.page.html',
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
