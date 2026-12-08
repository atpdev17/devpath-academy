import 'fake-indexeddb/auto';
import { computeVerifiedLevel } from '../../domain/competency-status';
import { Activity, DiagnosticQuestion } from '../../domain/content-model';
import { DevPathDatabase } from '../storage/dev-path-database';
import { LearningRepository } from './learning.repository';

const EXERCISE: Activity = {
  id: 'ex.html.page',
  kind: 'exercise',
  title: 'Pàgina semàntica',
  statement: 'Crea una pàgina.',
  objective: 'Practicar HTML.',
  competencyIds: ['dev.html'],
  level: 2,
  prerequisites: [],
  hints: ['Pista 1', 'Pista 2'],
  evaluationCriteria: ['Usa landmarks', 'Valida sense errors'],
  referenceSolution: 'Solució.',
  evidenceOfCompletion: 'Fitxer HTML.',
  estimatedMinutes: 30,
  portfolioOutcome: null,
};

function question(id: string, level: 1 | 2, correctOptionIndex = 0): DiagnosticQuestion {
  return {
    id,
    competencyId: 'dev.html',
    level,
    prompt: 'Pregunta?',
    options: ['A', 'B', 'C'],
    correctOptionIndex,
    explanation: 'Explicació.',
  };
}

describe('LearningRepository', () => {
  let database: DevPathDatabase;
  let repository: LearningRepository;

  beforeEach(() => {
    database = new DevPathDatabase(`learning-${crypto.randomUUID()}`);
    repository = new LearningRepository(database);
  });

  afterEach(async () => {
    database.close();
    await database.delete();
  });

  it('crea evidència només per respostes correctes i no la duplica en repetir el diagnòstic', async () => {
    const submission = {
      declaredLevels: [{ competencyId: 'dev.html', level: 3 as const }],
      answers: [
        { question: question('q1', 1), selectedIndex: 0 },
        { question: question('q2', 2), selectedIndex: 1 },
      ],
    };
    expect(await repository.submitDiagnostic(submission)).toEqual({
      correct: 1,
      total: 2,
      evidenceCreated: 1,
    });
    expect(await repository.submitDiagnostic(submission)).toMatchObject({ evidenceCreated: 0 });
    const snapshot = await repository.readSnapshot();
    expect(snapshot.evidence).toHaveLength(1);
    expect(snapshot.claims.map((claim) => claim.level)).toEqual([3, 3]);
  });

  it('registra els recursos completats com a historial sense verificar nivells', async () => {
    const resource = { id: 'res.x', competencyIds: ['dev.html', 'dev.css'], level: 2 as const };
    await repository.setResourceStatus(resource, 'started');
    await repository.setResourceStatus(resource, 'completed');
    await repository.setResourceStatus(resource, 'completed');
    const snapshot = await repository.readSnapshot();
    expect(snapshot.resourceProgress[0]).toMatchObject({ status: 'completed' });
    expect(snapshot.resourceProgress[0]?.startedAt).toBeInstanceOf(Date);
    expect(snapshot.evidence.map((item) => item.kind)).toEqual([
      'resource-consulted',
      'resource-consulted',
    ]);
    expect(computeVerifiedLevel(snapshot.evidence)).toBe(0);
  });

  it('exigeix tots els criteris i rebaixa el nivell si es consulta la solució', async () => {
    const attempt = await repository.getOrStartAttempt(EXERCISE.id);
    await repository.updateAttempt(attempt.id, { criteriaMet: [0] });
    await expect(repository.completeAttempt(attempt.id, EXERCISE)).rejects.toThrow(/criteris/);

    await repository.updateAttempt(attempt.id, {
      criteriaMet: [0, 1],
      hintsRevealed: 2,
      solutionViewed: true,
    });
    await repository.updateAttempt(attempt.id, { hintsRevealed: 1, solutionViewed: false });
    expect(await repository.completeAttempt(attempt.id, EXERCISE)).toEqual({ evidenceCreated: 1 });

    const snapshot = await repository.readSnapshot();
    expect(snapshot.attempts[0]).toMatchObject({
      status: 'completed',
      hintsRevealed: 2,
      solutionViewed: true,
    });
    expect(snapshot.evidence[0]).toMatchObject({ kind: 'exercise', level: 1 });
    await expect(repository.updateAttempt(attempt.id, { answer: 'canvi' })).rejects.toThrow(
      /completat/,
    );
    expect((await repository.getOrStartAttempt(EXERCISE.id)).id).not.toBe(attempt.id);
  });

  it('demana enllaç i reflexió per completar un projecte i en crea evidència', async () => {
    const project = await repository.saveProject(null, {
      activityId: null,
      title: 'Portafolis',
      description: 'Web personal',
      technologies: ['Angular', ' '],
      competencyIds: ['dev.angular', 'dev.html'],
      repositoryUrl: '',
      resultUrl: null,
    });
    expect(project.technologies).toEqual(['Angular']);
    await expect(
      repository.completeProject(project.id, 'He après molt sobre Angular i signals.', [
        { competencyId: 'dev.angular', level: 3 },
      ]),
    ).rejects.toThrow(/enllaç/);

    await repository.saveProject(project.id, {
      ...project,
      repositoryUrl: 'https://github.com/example/portfolio',
    });
    await expect(repository.completeProject(project.id, 'Curt', [])).rejects.toThrow(/reflexió/);
    await repository.completeProject(project.id, 'He après molt sobre Angular i signals.', [
      { competencyId: 'dev.angular', level: 3 },
      { competencyId: 'dev.sql', level: 3 },
    ]);
    const snapshot = await repository.readSnapshot();
    expect(snapshot.projects[0]?.status).toBe('completed');
    expect(snapshot.evidence.map((item) => [item.competencyId, item.kind])).toEqual([
      ['dev.angular', 'project'],
    ]);
  });

  it('retira evidències amb un registre nou sense esborrar l’historial', async () => {
    const attempt = await repository.getOrStartAttempt(EXERCISE.id);
    await repository.updateAttempt(attempt.id, { criteriaMet: [0, 1] });
    await repository.completeAttempt(attempt.id, EXERCISE);
    const [original] = (await repository.readSnapshot()).evidence;
    await repository.withdrawEvidence(original!.id, 'Ho vaig fer amb ajuda externa.');
    const evidence = (await repository.readSnapshot()).evidence;
    expect(evidence).toHaveLength(2);
    expect(evidence[1]).toMatchObject({ supersedesId: original!.id, withdrawn: true });
    expect(computeVerifiedLevel(evidence)).toBe(0);
  });

  it('activa itineraris i rebutja enllaços insegurs', async () => {
    const enrollment = await repository.enroll({
      pathId: 'path.web',
      name: 'Web',
      goal: 'Aprendre web',
      customTargets: [],
      activate: true,
    });
    expect((await repository.readSnapshot()).profile?.activePathEnrollmentId).toBe(enrollment.id);
    await expect(
      repository.enroll({
        pathId: null,
        name: 'Buit',
        goal: '',
        customTargets: [],
        activate: false,
      }),
    ).rejects.toThrow(/objectiu/);
    await expect(
      repository.saveProject(null, {
        activityId: null,
        title: 'X',
        description: '',
        technologies: [],
        competencyIds: [],
        repositoryUrl: 'javascript:alert(1)',
        resultUrl: null,
      }),
    ).rejects.toThrow();
  });
});
