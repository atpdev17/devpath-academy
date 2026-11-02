import { AsyncPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  BrowserStorageService,
  BrowserStorageStatus,
} from '../../platform/browser/browser-storage.service';
import { ProfileRepository } from '../../platform/storage/profile.repository';
import { formatBytes } from '../../shared/format-bytes';

@Component({
  selector: 'app-dashboard-page',
  imports: [AsyncPipe, RouterLink],
  templateUrl: './dashboard.page.html',
})
export class DashboardPage implements OnInit {
  private readonly profileRepository = inject(ProfileRepository);
  private readonly browserStorage = inject(BrowserStorageService);

  protected readonly profile$ = this.profileRepository.observePrimary();
  protected readonly storage = signal<BrowserStorageStatus | null>(null);
  protected readonly formatBytes = formatBytes;

  async ngOnInit(): Promise<void> {
    this.storage.set(await this.browserStorage.getStatus());
  }
}
