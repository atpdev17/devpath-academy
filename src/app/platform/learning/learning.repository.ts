import { Injectable } from '@angular/core';
import { liveQuery } from 'dexie';
import { Observable } from 'rxjs';
import { Activity, DiagnosticQuestion, PathTarget, Resource } from '../../domain/content-model';
import {
  ActivityAttempt,
  CompetencyClaim,
  CustomResource,
  Evidence,
  EvidenceKind,
  EvidenceSourceType,
  LEARNER_PROFILE_ID,
  LearnerProfile,
  MAX_FREE_TEXT_LENGTH,
  PathEnrollment,
  PortfolioProject,
  ResourceProgress,
  ResourceStatus,
  StudySession,
} from '../../domain/learner-model';
import {
  assertActivityAttempt,
  assertCompetencyClaim,
  assertCustomResource,
  assertEvidence,
  assertLearnerProfile,
  assertPathEnrollment,
  assertPortfolioProject,
  assertResourceProgress,
  assertStudySession,
  LearnerDataError,
} from '../../domain/learner-validation';
import { CompetencyLevel, PositiveLevel } from '../../domain/levels';
import { DevPathDatabase } from '../storage/dev-path-database';

/** Everything the learner has recorded, read in one consistent transaction. */
export interface LearnerSnapshot {
  profile: LearnerProfile | null;
  claims: CompetencyClaim[];
  evidence: Evidence[];
  resourceProgress: ResourceProgress[];
  customResources: CustomResource[];
  enrollments: PathEnrollment[];
  attempts: ActivityAttempt[];
  projects: PortfolioProject[];
  sessions: StudySession[];
}

export const EMPTY_SNAPSHOT: LearnerSnapshot = {
  profile: null,
  claims: [],
  evidence: [],
  resourceProgress: [],
  customResources: [],
  enrollments: [],
  attempts: [],
  projects: [],
  sessions: [],
};

export interface LearnerProfileInput {
  goals: string[];
  careerGoal: string;
  specialtyIds: string[];
  hoursPerWeek: number;
  preferredSessionMinutes: number;
}

export interface DiagnosticSubmission {
  declaredLevels: Array<{ competencyId: string; level: CompetencyLevel }>;
  answers: Array<{ question: DiagnosticQuestion; selectedIndex: number }>;
}

export interface DiagnosticResult {
  correct: number;
  total: number;
  evidenceCreated: number;
}

export type CustomResourceInput = Omit<CustomResource, 'id' | 'createdAt' | 'updatedAt'>;

export interface ProjectInput {
  activityId: string | null;
  title: string;
  description: string;
  technologies: string[];
  competencyIds: string[];
  repositoryUrl: string | null;
  resultUrl: string | null;
}

function trimText(value: string, max = MAX_FREE_TEXT_LENGTH): string {
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw new LearnerDataError(`El text supera el màxim de ${max} caràcters.`);
  }
  return trimmed;
}

function cleanLink(value: string | null): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

@Injectable({ providedIn: 'root' })
export class LearningRepository {
  constructor(private readonly database: DevPathDatabase) {}

  private get learningTables() {
    const db = this.database;
    return [
      db.learnerProfiles,
      db.competencyClaims,
      db.evidence,
      db.resourceProgress,
      db.customResources,
      db.pathEnrollments,
      db.activityAttempts,
      db.projects,
      db.studySessions,
    ];
  }

  observeSnapshot(): Observable<LearnerSnapshot> {
    return new Observable<LearnerSnapshot>((subscriber) => {
      const subscription = liveQuery(() => this.readSnapshot()).subscribe({
        next: (value) => subscriber.next(value),
        error: (error: unknown) => subscriber.error(error),
      });
      return () => subscription.unsubscribe();
    });
  }

  readSnapshot(): Promise<LearnerSnapshot> {
    const db = this.database;
    return db.transaction('r', this.learningTables, async () => ({
      profile: (await db.learnerProfiles.get(LEARNER_PROFILE_ID)) ?? null,
      claims: await db.competencyClaims.orderBy('createdAt').toArray(),
      evidence: await db.evidence.orderBy('createdAt').toArray(),
      resourceProgress: await db.resourceProgress.toArray(),
      customResources: await db.customResources.orderBy('createdAt').toArray(),
      enrollments: await db.pathEnrollments.orderBy('startedAt').toArray(),
      attempts: await db.activityAttempts.toArray(),
      projects: await db.projects.orderBy('updatedAt').reverse().toArray(),
      sessions: await db.studySessions.orderBy('startedAt').reverse().toArray(),
    }));
  }

  // ---------------------------------------------------------------- Profile

  async saveProfile(input: LearnerProfileInput): Promise<LearnerProfile> {
    return this.database.transaction('rw', this.database.learnerProfiles, async () => {
      const existing = await this.database.learnerProfiles.get(LEARNER_PROFILE_ID);
      const now = new Date();
      const profile: LearnerProfile = {
        id: LEARNER_PROFILE_ID,
        goals: input.goals.map((goal) => trimText(goal, 300)).filter(Boolean),
        careerGoal: trimText(input.careerGoal, 600),
        specialtyIds: [...new Set(input.specialtyIds)],
        availability: {
          hoursPerWeek: input.hoursPerWeek,
          preferredSessionMinutes: input.preferredSessionMinutes,
        },
        activePathEnrollmentId: existing?.activePathEnrollmentId ?? null,
        diagnosticCompletedAt: existing?.diagnosticCompletedAt ?? null,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      assertLearnerProfile(profile);
      await this.database.learnerProfiles.put(profile);
      return profile;
    });
  }

  // ------------------------------------------------- Claims and evidence

  async declareLevel(competencyId: string, level: CompetencyLevel, note = ''): Promise<void> {
    const claim: CompetencyClaim = {
      id: crypto.randomUUID(),
      competencyId,
      level,
      note: trimText(note),
      createdAt: new Date(),
    };
    assertCompetencyClaim(claim);
    await this.database.competencyClaims.add(claim);
  }

  private buildEvidence(input: {
    competencyId: string;
    kind: EvidenceKind;
    level: PositiveLevel;
    sourceType: EvidenceSourceType;
    sourceId: string | null;
    note?: string;
    link?: string | null;
    supersedesId?: string | null;
    withdrawn?: boolean;
  }): Evidence {
    const evidence: Evidence = {
      id: crypto.randomUUID(),
      competencyId: input.competencyId,
      kind: input.kind,
      level: input.level,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      note: trimText(input.note ?? ''),
      link: cleanLink(input.link ?? null),
      createdAt: new Date(),
      supersedesId: input.supersedesId ?? null,
      withdrawn: input.withdrawn ?? false,
    };
    assertEvidence(evidence);
    return evidence;
  }

  /** Evidence is never edited: a withdrawal is a new record that supersedes the old one. */
  async withdrawEvidence(evidenceId: string, reason: string): Promise<void> {
    await this.database.transaction('rw', this.database.evidence, async () => {
      const original = await this.database.evidence.get(evidenceId);
      if (!original) {
        throw new LearnerDataError('L’evidència no existeix.');
      }
      await this.database.evidence.add(
        this.buildEvidence({
          competencyId: original.competencyId,
          kind: original.kind,
          level: original.level,
          sourceType: original.sourceType,
          sourceId: original.sourceId,
          note: reason,
          supersedesId: original.id,
          withdrawn: true,
        }),
      );
    });
  }

  // ------------------------------------------------------------ Resources

  async setResourceStatus(
    resource: Pick<Resource, 'id' | 'competencyIds' | 'level'>,
    status: ResourceStatus,
  ): Promise<void> {
    const db = this.database;
    await db.transaction('rw', db.resourceProgress, db.evidence, async () => {
      const existing = await db.resourceProgress.get(resource.id);
      const now = new Date();
      const progress: ResourceProgress = {
        resourceId: resource.id,
        status,
        note: existing?.note ?? '',
        startedAt:
          status === 'pending' ? (existing?.startedAt ?? null) : (existing?.startedAt ?? now),
        completedAt: status === 'completed' ? (existing?.completedAt ?? now) : null,
        updatedAt: now,
      };
      assertResourceProgress(progress);
      await db.resourceProgress.put(progress);
      if (status === 'completed' && existing?.status !== 'completed') {
        // Consulted content is recorded as history but never verifies a level.
        await db.evidence.bulkAdd(
          resource.competencyIds.map((competencyId) =>
            this.buildEvidence({
              competencyId,
              kind: 'resource-consulted',
              level: resource.level,
              sourceType: 'resource',
              sourceId: resource.id,
            }),
          ),
        );
      }
    });
  }

  async addCustomResource(input: CustomResourceInput): Promise<CustomResource> {
    const now = new Date();
    const resource: CustomResource = {
      ...input,
      id: `custom.${crypto.randomUUID()}`,
      title: trimText(input.title, 200),
      description: trimText(input.description),
      url: input.url.trim(),
      provider: trimText(input.provider, 200),
      createdAt: now,
      updatedAt: now,
    };
    assertCustomResource(resource);
    await this.database.customResources.add(resource);
    return resource;
  }

  async updateCustomResource(id: string, input: CustomResourceInput): Promise<void> {
    await this.database.transaction('rw', this.database.customResources, async () => {
      const existing = await this.database.customResources.get(id);
      if (!existing) {
        throw new LearnerDataError('El recurs personalitzat no existeix.');
      }
      const updated: CustomResource = {
        ...existing,
        ...input,
        title: trimText(input.title, 200),
        description: trimText(input.description),
        url: input.url.trim(),
        provider: trimText(input.provider, 200),
        updatedAt: new Date(),
      };
      assertCustomResource(updated);
      await this.database.customResources.put(updated);
    });
  }

  /** Removes a custom resource the learner created. Progress history is kept. */
  async deleteCustomResource(id: string): Promise<void> {
    await this.database.customResources.delete(id);
  }

  // ----------------------------------------------------------- Learning paths

  async enroll(input: {
    pathId: string | null;
    name: string;
    goal: string;
    customTargets: PathTarget[];
    activate: boolean;
  }): Promise<PathEnrollment> {
    const db = this.database;
    return db.transaction('rw', db.pathEnrollments, db.learnerProfiles, async () => {
      const now = new Date();
      const enrollment: PathEnrollment = {
        id: crypto.randomUUID(),
        pathId: input.pathId,
        name: trimText(input.name, 200),
        goal: trimText(input.goal, 600),
        customTargets: input.customTargets,
        status: 'active',
        startedAt: now,
        updatedAt: now,
        completedAt: null,
      };
      assertPathEnrollment(enrollment);
      await db.pathEnrollments.add(enrollment);
      if (input.activate) {
        await this.setActiveEnrollmentInTransaction(enrollment.id);
      }
      return enrollment;
    });
  }

  async setActiveEnrollment(enrollmentId: string | null): Promise<void> {
    await this.database.transaction('rw', this.database.learnerProfiles, () =>
      this.setActiveEnrollmentInTransaction(enrollmentId),
    );
  }

  private async setActiveEnrollmentInTransaction(enrollmentId: string | null): Promise<void> {
    const existing = await this.database.learnerProfiles.get(LEARNER_PROFILE_ID);
    const now = new Date();
    const profile: LearnerProfile = existing
      ? { ...existing, activePathEnrollmentId: enrollmentId, updatedAt: now }
      : {
          id: LEARNER_PROFILE_ID,
          goals: [],
          careerGoal: '',
          specialtyIds: [],
          availability: { hoursPerWeek: 5, preferredSessionMinutes: 45 },
          activePathEnrollmentId: enrollmentId,
          diagnosticCompletedAt: null,
          createdAt: now,
          updatedAt: now,
        };
    assertLearnerProfile(profile);
    await this.database.learnerProfiles.put(profile);
  }

  async setEnrollmentStatus(id: string, status: PathEnrollment['status']): Promise<void> {
    await this.database.transaction('rw', this.database.pathEnrollments, async () => {
      const existing = await this.database.pathEnrollments.get(id);
      if (!existing) {
        throw new LearnerDataError('L’itinerari no existeix.');
      }
      const now = new Date();
      await this.database.pathEnrollments.put({
        ...existing,
        status,
        updatedAt: now,
        completedAt: status === 'completed' ? (existing.completedAt ?? now) : null,
      });
    });
  }

  // ------------------------------------------------------------- Activities

  async getOrStartAttempt(activityId: string): Promise<ActivityAttempt> {
    return this.database.transaction('rw', this.database.activityAttempts, async () => {
      const open = await this.database.activityAttempts
        .where('activityId')
        .equals(activityId)
        .filter((attempt) => attempt.status !== 'completed')
        .first();
      if (open) {
        return open;
      }
      const now = new Date();
      const attempt: ActivityAttempt = {
        id: crypto.randomUUID(),
        activityId,
        status: 'started',
        hintsRevealed: 0,
        criteriaMet: [],
        solutionViewed: false,
        answer: '',
        reflection: '',
        link: null,
        startedAt: now,
        updatedAt: now,
        completedAt: null,
      };
      await this.database.activityAttempts.add(attempt);
      return attempt;
    });
  }

  async updateAttempt(
    attemptId: string,
    changes: Partial<
      Pick<
        ActivityAttempt,
        'hintsRevealed' | 'criteriaMet' | 'solutionViewed' | 'answer' | 'reflection' | 'link'
      >
    >,
  ): Promise<void> {
    await this.database.transaction('rw', this.database.activityAttempts, async () => {
      const existing = await this.database.activityAttempts.get(attemptId);
      if (!existing) {
        throw new LearnerDataError('L’intent no existeix.');
      }
      if (existing.status === 'completed') {
        throw new LearnerDataError('Un intent completat no es pot modificar.');
      }
      const updated: ActivityAttempt = {
        ...existing,
        ...changes,
        answer: changes.answer !== undefined ? trimText(changes.answer) : existing.answer,
        reflection:
          changes.reflection !== undefined ? trimText(changes.reflection) : existing.reflection,
        link: changes.link !== undefined ? cleanLink(changes.link) : existing.link,
        criteriaMet: changes.criteriaMet
          ? [...new Set(changes.criteriaMet)].sort()
          : existing.criteriaMet,
        // Hints and solution views can only grow: revealing is not reversible.
        hintsRevealed: Math.max(existing.hintsRevealed, changes.hintsRevealed ?? 0),
        solutionViewed: existing.solutionViewed || (changes.solutionViewed ?? false),
        updatedAt: new Date(),
      };
      assertActivityAttempt(updated);
      await this.database.activityAttempts.put(updated);
    });
  }

  /**
   * Completes an exercise. Evidence is only created when every evaluation criterion is met.
   * Viewing the reference solution before finishing lowers the evidenced level by one.
   */
  async completeAttempt(
    attemptId: string,
    activity: Activity,
  ): Promise<{ evidenceCreated: number }> {
    const db = this.database;
    return db.transaction('rw', db.activityAttempts, db.evidence, async () => {
      const attempt = await db.activityAttempts.get(attemptId);
      if (!attempt || attempt.activityId !== activity.id) {
        throw new LearnerDataError('L’intent no correspon a aquesta activitat.');
      }
      if (attempt.status === 'completed') {
        return { evidenceCreated: 0 };
      }
      const allCriteriaMet = activity.evaluationCriteria.every((_, index) =>
        attempt.criteriaMet.includes(index),
      );
      if (!allCriteriaMet) {
        throw new LearnerDataError(
          'Per completar l’activitat cal complir tots els criteris d’avaluació.',
        );
      }
      if (activity.kind === 'project' && !attempt.link) {
        throw new LearnerDataError('Un projecte necessita un enllaç al repositori o al resultat.');
      }
      const now = new Date();
      await db.activityAttempts.put({
        ...attempt,
        status: 'completed',
        updatedAt: now,
        completedAt: now,
      });
      const level = (
        attempt.solutionViewed ? Math.max(1, activity.level - 1) : activity.level
      ) as PositiveLevel;
      const evidence = activity.competencyIds.map((competencyId) =>
        this.buildEvidence({
          competencyId,
          kind: activity.kind === 'project' ? 'project' : 'exercise',
          level,
          sourceType: 'activity',
          sourceId: activity.id,
          note: attempt.solutionViewed
            ? 'Completat després de consultar la solució de referència.'
            : 'Completat complint tots els criteris d’avaluació.',
          link: attempt.link,
        }),
      );
      await db.evidence.bulkAdd(evidence);
      return { evidenceCreated: evidence.length };
    });
  }

  // --------------------------------------------------------------- Projects

  async saveProject(id: string | null, input: ProjectInput): Promise<PortfolioProject> {
    return this.database.transaction('rw', this.database.projects, async () => {
      const existing = id ? await this.database.projects.get(id) : undefined;
      const now = new Date();
      const project: PortfolioProject = {
        id: existing?.id ?? crypto.randomUUID(),
        activityId: input.activityId,
        title: trimText(input.title, 200),
        description: trimText(input.description),
        status: existing?.status ?? 'in-progress',
        technologies: input.technologies.map((item) => trimText(item, 60)).filter(Boolean),
        competencyIds: [...new Set(input.competencyIds)],
        repositoryUrl: cleanLink(input.repositoryUrl),
        resultUrl: cleanLink(input.resultUrl),
        reflection: existing?.reflection ?? '',
        startedAt: existing?.startedAt ?? now,
        updatedAt: now,
        completedAt: existing?.completedAt ?? null,
      };
      assertPortfolioProject(project);
      await this.database.projects.put(project);
      return project;
    });
  }

  /**
   * Marks a project as completed and records project evidence for the demonstrated
   * competencies. A public link and a reflection are required as proof.
   */
  async completeProject(
    id: string,
    reflection: string,
    demonstrated: Array<{ competencyId: string; level: PositiveLevel }>,
  ): Promise<void> {
    const db = this.database;
    await db.transaction('rw', db.projects, db.evidence, async () => {
      const project = await db.projects.get(id);
      if (!project) {
        throw new LearnerDataError('El projecte no existeix.');
      }
      const link = project.repositoryUrl ?? project.resultUrl;
      if (!link) {
        throw new LearnerDataError(
          'Afegeix l’enllaç al repositori o al resultat abans de completar-lo.',
        );
      }
      const cleanReflection = trimText(reflection);
      if (cleanReflection.length < 20) {
        throw new LearnerDataError(
          'Escriu una reflexió d’almenys 20 caràcters sobre què has après.',
        );
      }
      const now = new Date();
      await db.projects.put({
        ...project,
        status: 'completed',
        reflection: cleanReflection,
        updatedAt: now,
        completedAt: project.completedAt ?? now,
      });
      await db.evidence.bulkAdd(
        demonstrated
          .filter((item) => project.competencyIds.includes(item.competencyId))
          .map((item) =>
            this.buildEvidence({
              competencyId: item.competencyId,
              kind: 'project',
              level: item.level,
              sourceType: 'project',
              sourceId: project.id,
              note: cleanReflection.slice(0, 500),
              link,
            }),
          ),
      );
    });
  }

  async setProjectStatus(id: string, status: 'planned' | 'in-progress'): Promise<void> {
    await this.database.transaction('rw', this.database.projects, async () => {
      const project = await this.database.projects.get(id);
      if (!project) {
        throw new LearnerDataError('El projecte no existeix.');
      }
      await this.database.projects.put({
        ...project,
        status,
        updatedAt: new Date(),
        completedAt: null,
      });
    });
  }

  // --------------------------------------------------------------- Sessions

  async addStudySession(input: Omit<StudySession, 'id'>): Promise<void> {
    const session: StudySession = { ...input, id: crypto.randomUUID(), note: trimText(input.note) };
    assertStudySession(session);
    await this.database.studySessions.add(session);
  }

  // ------------------------------------------------------------- Diagnostic

  /**
   * Stores the declared levels and creates assessment evidence for each correct answer.
   * Incorrect answers create no evidence and never lower a level.
   */
  async submitDiagnostic(submission: DiagnosticSubmission): Promise<DiagnosticResult> {
    const db = this.database;
    return db.transaction('rw', db.competencyClaims, db.evidence, db.learnerProfiles, async () => {
      const now = new Date();
      const previousClaims = await db.competencyClaims.orderBy('createdAt').toArray();
      const latestLevel = new Map(previousClaims.map((claim) => [claim.competencyId, claim.level]));
      for (const declared of submission.declaredLevels) {
        // Unchanged declarations are not repeated, so the history only records real changes.
        if ((latestLevel.get(declared.competencyId) ?? 0) === declared.level) {
          continue;
        }
        const claim: CompetencyClaim = {
          id: crypto.randomUUID(),
          competencyId: declared.competencyId,
          level: declared.level,
          note: 'Declarat al diagnòstic.',
          createdAt: now,
        };
        assertCompetencyClaim(claim);
        await db.competencyClaims.add(claim);
      }
      const correct = submission.answers.filter(
        ({ question, selectedIndex }) => question.correctOptionIndex === selectedIndex,
      );
      // A question already answered correctly does not add weight again when repeated.
      const alreadyEvidenced = new Set(
        (await db.evidence.where('kind').equals('assessment').toArray())
          .filter((item) => item.sourceType === 'question' && !item.withdrawn)
          .map((item) => item.sourceId),
      );
      const fresh = correct.filter(({ question }) => !alreadyEvidenced.has(question.id));
      await db.evidence.bulkAdd(
        fresh.map(({ question }) =>
          this.buildEvidence({
            competencyId: question.competencyId,
            kind: 'assessment',
            level: question.level,
            sourceType: 'question',
            sourceId: question.id,
            note: 'Resposta correcta al diagnòstic.',
          }),
        ),
      );
      const profile = await db.learnerProfiles.get(LEARNER_PROFILE_ID);
      if (profile) {
        await db.learnerProfiles.put({ ...profile, diagnosticCompletedAt: now, updatedAt: now });
      }
      return {
        correct: correct.length,
        total: submission.answers.length,
        evidenceCreated: fresh.length,
      };
    });
  }
}
