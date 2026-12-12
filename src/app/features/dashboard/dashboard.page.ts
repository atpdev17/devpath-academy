import { AsyncPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CompetencyStatus } from '../../domain/competency-status';
import { CompetencyLevel } from '../../domain/levels';
import { Recommendation } from '../../domain/path-engine';
import {
  BrowserStorageService,
  BrowserStorageStatus,
} from '../../platform/browser/browser-storage.service';
import { LearningService } from '../../platform/learning/learning.service';
import { ProfileRepository } from '../../platform/storage/profile.repository';
import { formatBytes } from '../../shared/format-bytes';
import { EVIDENCE_LABELS, formatMinutes, percent } from '../../shared/labels';
import { IconComponent, IconName } from '../../shared/ui/icon.component';
import { LearningStateComponent } from '../../shared/ui/learning-state.component';
import { LevelMeterComponent } from '../../shared/ui/level-meter.component';
import { ProgressRingComponent } from '../../shared/ui/progress-ring.component';

const RECOMMENDATION_META: Record<Recommendation['kind'], { label: string; icon: IconName }> = {
  diagnostic: { label: 'Diagnòstic', icon: 'diagnostic' },
  review: { label: 'Repàs', icon: 'clock' },
  activity: { label: 'Exercici', icon: 'practice' },
  resource: { label: 'Recurs', icon: 'resources' },
  project: { label: 'Projecte', icon: 'portfolio' },
};

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DATE_FORMAT = new Intl.DateTimeFormat('ca', { day: 'numeric', month: 'short' });

interface DevelopingCompetency {
  id: string;
  name: string;
  status: CompetencyStatus;
  targetLevel: CompetencyLevel | null;
}

interface ActivityEntry {
  date: Date;
  icon: IconName;
  title: string;
  detail: string;
  link: string | null;
}

@Component({
  selector: 'app-dashboard-page',
  imports: [
    AsyncPipe,
    RouterLink,
    IconComponent,
    LearningStateComponent,
    LevelMeterComponent,
    ProgressRingComponent,
  ],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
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
  protected readonly recommendationMeta = RECOMMENDATION_META;
  protected readonly formatDate = (date: Date) => DATE_FORMAT.format(date);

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

  /** Active path progress when there is one; otherwise verified share of chosen specialties. */
  protected readonly overall = computed(() => {
    const active = this.learning.activeEnrollment();
    if (active) {
      return {
        value: percent(active.progress.ratio),
        label: 'Progrés de l’itinerari actiu',
        caption: `${active.progress.requiredAchieved} de ${active.progress.requiredTotal} competències obligatòries assolides`,
      };
    }
    const catalog = this.learning.catalog();
    const chosen = this.learning.snapshot().profile?.specialtyIds ?? [];
    const scope = (catalog?.competencies ?? []).filter(
      (competency) => chosen.length === 0 || chosen.includes(competency.specialtyId),
    );
    const verified = scope.filter(
      (competency) => this.learning.statusOf(competency.id).verifiedLevel > 0,
    ).length;
    return {
      value: scope.length === 0 ? 0 : Math.round((verified / scope.length) * 100),
      label: 'Competències verificades',
      caption: `${verified} de ${scope.length} competències amb nivell verificat`,
    };
  });

  protected readonly developing = computed<DevelopingCompetency[]>(() => {
    const catalog = this.learning.catalog();
    if (!catalog) {
      return [];
    }
    const targets = new Map(
      (this.learning.activeEnrollment()?.targets ?? []).map((target) => [
        target.competencyId,
        target.targetLevel,
      ]),
    );
    const gapIds = this.learning
      .activeGaps()
      .filter((gap) => gap.unlocked)
      .map((gap) => gap.competencyId);
    const worked = [...this.learning.statuses().values()]
      .filter(
        (status) =>
          (status.declaredLevel > 0 || status.verifiedLevel > 0) &&
          !gapIds.includes(status.competencyId),
      )
      .sort((a, b) => Number(b.needsReview) - Number(a.needsReview))
      .map((status) => status.competencyId);
    return [...gapIds, ...worked].slice(0, 5).flatMap((id) => {
      const competency = catalog.competencyById.get(id);
      return competency
        ? [
            {
              id,
              name: competency.name,
              status: this.learning.statusOf(id),
              targetLevel: (targets.get(id) ?? null) as CompetencyLevel | null,
            },
          ]
        : [];
    });
  });

  protected readonly recentActivity = computed<ActivityEntry[]>(() => {
    const catalog = this.learning.catalog();
    const snapshot = this.learning.snapshot();
    const competencyName = (id: string) => catalog?.competencyById.get(id)?.name ?? id;
    const entries: ActivityEntry[] = [
      ...snapshot.evidence
        .filter((item) => !item.withdrawn)
        .map((item) => ({
          date: item.createdAt,
          icon: (item.kind === 'project'
            ? 'portfolio'
            : item.kind === 'exercise'
              ? 'practice'
              : item.kind === 'assessment'
                ? 'diagnostic'
                : 'resources') as IconName,
          title: EVIDENCE_LABELS[item.kind],
          detail: competencyName(item.competencyId),
          link: `/competencies/${item.competencyId}`,
        })),
      ...snapshot.sessions.map((session) => ({
        date: session.startedAt,
        icon: 'clock' as IconName,
        title: 'Sessió d’estudi',
        detail: formatMinutes(session.durationMinutes),
        link: '/progress',
      })),
      ...snapshot.enrollments.map((enrollment) => ({
        date: enrollment.startedAt,
        icon: 'paths' as IconName,
        title: 'Itinerari començat',
        detail: enrollment.name,
        link: enrollment.pathId ? `/paths/${enrollment.pathId}` : '/paths',
      })),
    ];
    return entries.sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 6);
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
