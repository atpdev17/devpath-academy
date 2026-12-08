import { AsyncPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Recommendation } from '../../domain/path-engine';
import {
  BrowserStorageService,
  BrowserStorageStatus,
} from '../../platform/browser/browser-storage.service';
import { LearningService } from '../../platform/learning/learning.service';
import { ProfileRepository } from '../../platform/storage/profile.repository';
import { formatBytes } from '../../shared/format-bytes';
import { formatMinutes, percent } from '../../shared/labels';
import { LearningStateComponent } from '../../shared/ui/learning-state.component';

const RECOMMENDATION_LABELS: Record<Recommendation['kind'], string> = {
  diagnostic: 'Diagnòstic',
  review: 'Repàs',
  activity: 'Exercici',
  resource: 'Recurs',
  project: 'Projecte',
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

@Component({
  selector: 'app-dashboard-page',
  imports: [AsyncPipe, RouterLink, LearningStateComponent],
  templateUrl: './dashboard.page.html',
  styles: `
    .dashboard-progress {
      margin-block: 1.25rem;
    }
  `,
})
export class DashboardPage implements OnInit {
  private readonly profileRepository = inject(ProfileRepository);
  private readonly browserStorage = inject(BrowserStorageService);
  protected readonly learning = inject(LearningService);

  protected readonly profile$ = this.profileRepository.observePrimary();
  protected readonly storage = signal<BrowserStorageStatus | null>(null);
  protected readonly formatBytes = formatBytes;
  protected readonly formatMinutes = formatMinutes;
  protected readonly percent = percent;
  protected readonly recommendationLabels = RECOMMENDATION_LABELS;

  /** Aggregates computed only from stored records; nothing is estimated or simulated. */
  protected readonly summary = computed(() => {
    const snapshot = this.learning.snapshot();
    const statuses = [...this.learning.statuses().values()];
    const weekAgo = Date.now() - WEEK_MS;
    return {
      verified: statuses.filter((status) => status.verifiedLevel > 0).length,
      declaredOnly: statuses.filter((status) => status.declaredAboveVerified).length,
      needsReview: statuses.filter((status) => status.needsReview).length,
      completedActivities: snapshot.attempts.filter((attempt) => attempt.status === 'completed')
        .length,
      completedProjects: snapshot.projects.filter((project) => project.status === 'completed')
        .length,
      minutesThisWeek: snapshot.sessions
        .filter((session) => session.startedAt.getTime() >= weekAgo)
        .reduce((total, session) => total + session.durationMinutes, 0),
      hasActivity:
        snapshot.claims.length +
          snapshot.evidence.length +
          snapshot.sessions.length +
          snapshot.attempts.length >
        0,
    };
  });

  async ngOnInit(): Promise<void> {
    this.storage.set(await this.browserStorage.getStatus());
  }

  protected recommendationLink(recommendation: Recommendation): string | null {
    switch (recommendation.kind) {
      case 'diagnostic':
        return '/diagnostic';
      case 'activity':
      case 'project':
        return recommendation.itemId ? `/practice/${recommendation.itemId}` : '/practice';
      case 'review':
        return recommendation.competencyId ? `/competencies/${recommendation.competencyId}` : null;
      case 'resource':
        return null;
    }
  }

  protected resourceUrl(recommendation: Recommendation): string | null {
    if (recommendation.kind !== 'resource' || !recommendation.itemId) {
      return null;
    }
    return this.learning.catalog()?.resourceById.get(recommendation.itemId)?.url ?? null;
  }

  protected titleOf(recommendation: Recommendation): string {
    const catalog = this.learning.catalog();
    if (!catalog) {
      return '';
    }
    if (recommendation.itemId) {
      return (
        catalog.activityById.get(recommendation.itemId)?.title ??
        catalog.resourceById.get(recommendation.itemId)?.title ??
        recommendation.itemId
      );
    }
    if (recommendation.competencyId) {
      return catalog.competencyById.get(recommendation.competencyId)?.name ?? '';
    }
    return 'Diagnòstic inicial';
  }
}
