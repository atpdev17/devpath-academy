import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ProfileRepository } from '../../platform/storage/profile.repository';

@Component({
  selector: 'app-developer-profile-page',
  imports: [FormsModule],
  templateUrl: './developer-profile.page.html',
})
export class DeveloperProfilePage implements OnInit {
  private readonly repository = inject(ProfileRepository);

  protected displayName = '';
  protected timeZone = this.detectTimeZone();
  protected saving = false;
  protected errorMessage = '';
  protected successMessage = '';
  protected hasProfile = false;

  async ngOnInit(): Promise<void> {
    const profile = await this.repository.getPrimary();
    if (profile) {
      this.displayName = profile.displayName;
      this.timeZone = profile.timeZone;
      this.hasProfile = true;
    }
  }

  protected async save(): Promise<void> {
    this.saving = true;
    this.errorMessage = '';
    this.successMessage = '';
    try {
      await this.repository.savePrimary({
        displayName: this.displayName,
        timeZone: this.timeZone,
        onboardingCompleted: true,
      });
      this.hasProfile = true;
      this.successMessage = 'El perfil s’ha desat localment.';
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No s’ha pogut desar el perfil.';
    } finally {
      this.saving = false;
    }
  }

  private detectTimeZone(): string {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  }
}
