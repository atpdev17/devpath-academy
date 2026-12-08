import { CompetencyStatus } from './competency-status';
import { ContentCatalog } from './content-model';
import {
  ActivityAttempt,
  CompetencyClaim,
  Evidence,
  LearnerProfile,
  PathEnrollment,
  PortfolioProject,
  ResourceProgress,
  StudySession,
} from './learner-model';
import { levelName } from './levels';

/** Personal data needed by the exporters; matches the platform snapshot shape. */
export interface ExportableLearnerData {
  profile: LearnerProfile | null;
  claims: CompetencyClaim[];
  evidence: Evidence[];
  resourceProgress: ResourceProgress[];
  enrollments: PathEnrollment[];
  attempts: ActivityAttempt[];
  projects: PortfolioProject[];
  sessions: StudySession[];
}

export const LEARNING_EXPORT_FORMAT = 'devpath-learning-export';
export const LEARNING_EXPORT_VERSION = 1;

/** Escapes characters that Markdown would interpret, so learner text stays literal. */
export function escapeMarkdown(value: string): string {
  return value.replace(/([\\`*_{}[\]()#+\-.!|<>~])/g, '\\$1').replace(/\r?\n/g, ' ');
}

function isoDate(value: Date | null): string {
  return value ? value.toISOString().slice(0, 10) : '—';
}

/**
 * Human-readable Markdown summary: competencies, paths, projects and sessions.
 * Usable as a note in any Markdown tool (for example, a future Obsidian vault).
 */
export function buildLearningMarkdown(
  catalog: ContentCatalog,
  data: ExportableLearnerData,
  statuses: ReadonlyMap<string, CompetencyStatus>,
  now: Date,
): string {
  const lines: string[] = [
    '---',
    `format: ${LEARNING_EXPORT_FORMAT}`,
    `version: ${LEARNING_EXPORT_VERSION}`,
    `exported: ${now.toISOString()}`,
    `content: ${catalog.packages.map((pkg) => `${pkg.id}@${pkg.version}`).join(', ')}`,
    '---',
    '',
    '# Resum d’aprenentatge — DevPath Academy',
    '',
  ];

  if (data.profile) {
    lines.push('## Objectius', '');
    if (data.profile.careerGoal) {
      lines.push(`- Objectiu professional: ${escapeMarkdown(data.profile.careerGoal)}`);
    }
    data.profile.goals.forEach((goal) => lines.push(`- ${escapeMarkdown(goal)}`));
    lines.push('');
  }

  const worked = catalog.competencies.filter((competency) => {
    const status = statuses.get(competency.id);
    return status && (status.verifiedLevel > 0 || status.declaredLevel > 0);
  });
  lines.push('## Competències', '');
  if (worked.length === 0) {
    lines.push('Encara no hi ha competències declarades ni verificades.', '');
  } else {
    lines.push('| Competència | Declarat | Verificat | Repàs |', '| --- | --- | --- | --- |');
    for (const competency of worked) {
      const status = statuses.get(competency.id) as CompetencyStatus;
      lines.push(
        `| ${escapeMarkdown(competency.name)} | ${levelName(status.declaredLevel)} | ${levelName(status.verifiedLevel)} | ${status.needsReview ? 'Sí' : 'No'} |`,
      );
    }
    lines.push('');
  }

  lines.push('## Itineraris', '');
  if (data.enrollments.length === 0) {
    lines.push('Cap itinerari començat.', '');
  } else {
    for (const enrollment of data.enrollments) {
      lines.push(
        `- ${escapeMarkdown(enrollment.name)} — ${enrollment.status} (des del ${isoDate(enrollment.startedAt)})`,
      );
    }
    lines.push('');
  }

  lines.push('## Projectes', '');
  if (data.projects.length === 0) {
    lines.push('Cap projecte registrat.', '');
  } else {
    for (const project of data.projects) {
      lines.push(`### ${escapeMarkdown(project.title)}`, '');
      lines.push(`- Estat: ${project.status}`);
      if (project.technologies.length > 0) {
        lines.push(`- Tecnologies: ${project.technologies.map(escapeMarkdown).join(', ')}`);
      }
      if (project.repositoryUrl) {
        lines.push(`- Repositori: <${project.repositoryUrl}>`);
      }
      if (project.resultUrl) {
        lines.push(`- Resultat: <${project.resultUrl}>`);
      }
      if (project.reflection) {
        lines.push(`- Reflexió: ${escapeMarkdown(project.reflection)}`);
      }
      lines.push('');
    }
  }

  const completedResources = data.resourceProgress.filter((item) => item.status === 'completed');
  lines.push('## Recursos completats', '');
  if (completedResources.length === 0) {
    lines.push('Cap recurs completat.', '');
  } else {
    for (const item of completedResources) {
      const resource = catalog.resourceById.get(item.resourceId);
      lines.push(
        resource
          ? `- [${escapeMarkdown(resource.title)}](<${resource.url}>) — ${isoDate(item.completedAt)}`
          : `- ${escapeMarkdown(item.resourceId)} — ${isoDate(item.completedAt)}`,
      );
    }
    lines.push('');
  }

  const totalMinutes = data.sessions.reduce((total, session) => total + session.durationMinutes, 0);
  lines.push(
    '## Sessions d’estudi',
    '',
    `${data.sessions.length} sessions, ${Math.round((totalMinutes / 60) * 10) / 10} hores en total.`,
    '',
  );
  return lines.join('\n');
}

/** Structured JSON export of the learner's data with content versions for traceability. */
export function buildLearningJson(
  catalog: ContentCatalog,
  data: ExportableLearnerData,
  now: Date,
): string {
  return JSON.stringify(
    {
      format: LEARNING_EXPORT_FORMAT,
      version: LEARNING_EXPORT_VERSION,
      exportedAt: now.toISOString(),
      content: catalog.packages,
      data,
    },
    null,
    2,
  );
}
