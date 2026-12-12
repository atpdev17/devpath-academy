import { computeAllStatuses } from './competency-status';
import { buildCatalog } from './content-validation';
import { Activity, Resource } from './content-model';
import {
  buildReinforcementTargets,
  computeGaps,
  computePathProgress,
  findPrerequisiteCycles,
  recommendNextSteps,
} from './path-engine';
import { competency, contentPackage, evidence } from './testing/fixtures';

const NOW = new Date('2026-06-02T00:00:00Z');

function resource(id: string, competencyId: string, overrides: Partial<Resource> = {}): Resource {
  return {
    id,
    title: id,
    description: 'Recurs de prova.',
    url: `https://example.org/${id}`,
    provider: 'Prova',
    specialtyIds: ['software-development'],
    topics: [],
    level: 1,
    languages: ['en'],
    type: 'documentation',
    cost: 'free',
    costNotes: '',
    prerequisites: [],
    competencyIds: [competencyId],
    verifiedAt: '2026-12-08',
    availability: 'available',
    limitations: '',
    verificationNotes: '',
    ...overrides,
  };
}

function exercise(id: string, competencyId: string, level: 1 | 2 | 3 | 4): Activity {
  return {
    id,
    kind: 'exercise',
    title: id,
    statement: 'Enunciat.',
    objective: 'Objectiu.',
    competencyIds: [competencyId],
    level,
    prerequisites: [],
    hints: [],
    evaluationCriteria: ['Criteri.'],
    referenceSolution: null,
    evidenceOfCompletion: 'Evidència.',
    estimatedMinutes: 30,
    portfolioOutcome: null,
  };
}

const catalog = buildCatalog([
  contentPackage({
    competencies: [
      competency('html'),
      competency('css', {
        requiredPrerequisites: [{ competencyId: 'html', minLevel: 1 }],
      }),
      competency('js', {
        level: 2,
        requiredPrerequisites: [{ competencyId: 'html', minLevel: 2 }],
        recommendedPrerequisites: [{ competencyId: 'css', minLevel: 1 }],
      }),
    ],
    resources: [
      resource('r-html-paid', 'html', { cost: 'paid' }),
      resource('r-html-free', 'html'),
      resource('r-js', 'js', { level: 2 }),
    ],
    activities: [exercise('ex-html-1', 'html', 1), exercise('ex-js-2', 'js', 2)],
  }),
]);

describe('path engine', () => {
  it('detecta cicles de prerequisits obligatoris', () => {
    expect(
      findPrerequisiteCycles([
        competency('a', { requiredPrerequisites: [{ competencyId: 'b', minLevel: 1 }] }),
        competency('b', { requiredPrerequisites: [{ competencyId: 'a', minLevel: 1 }] }),
      ]),
    ).toHaveLength(1);
    expect(findPrerequisiteCycles(catalog.competencies)).toEqual([]);
  });

  it('afegeix prerequisits obligatoris pendents i els ordena primer', () => {
    const statuses = computeAllStatuses(catalog, [], [], NOW);
    const gaps = computeGaps(
      [{ competencyId: 'js', targetLevel: 2, required: true }],
      statuses,
      catalog,
    );
    expect(gaps.map((gap) => gap.competencyId)).toEqual(['html', 'js']);
    expect(gaps[0]).toMatchObject({ viaPrerequisite: true, unlocked: true, targetLevel: 2 });
    expect(gaps[1]).toMatchObject({ unlocked: false });
    expect(gaps[1]?.missingRecommended).toEqual([{ competencyId: 'css', minLevel: 1 }]);
  });

  it('no bloqueja per prerequisits recomanats i accepta el nivell declarat per desbloquejar', () => {
    const claims = [
      { id: 'c1', competencyId: 'html', level: 2 as const, note: '', createdAt: NOW },
    ];
    const statuses = computeAllStatuses(catalog, claims, [], NOW);
    const gaps = computeGaps(
      [{ competencyId: 'js', targetLevel: 2, required: true }],
      statuses,
      catalog,
    );
    const js = gaps.find((gap) => gap.competencyId === 'js');
    expect(js?.unlocked).toBe(true);
    expect(js?.missingRecommended).toHaveLength(1);
  });

  it('distingeix completar recursos de dominar competències en el progrés', () => {
    const consulted = [evidence('html', 'resource-consulted', 2)];
    const statuses = computeAllStatuses(catalog, [], consulted, NOW);
    const targets = [
      { competencyId: 'html', targetLevel: 2 as const, required: true },
      { competencyId: 'css', targetLevel: 1 as const, required: false },
    ];
    expect(computePathProgress(targets, statuses)).toMatchObject({ ratio: 0, completed: false });

    const verified = computeAllStatuses(catalog, [], [evidence('html', 'exercise', 2)], NOW);
    expect(computePathProgress(targets, verified)).toMatchObject({
      ratio: 1,
      completed: true,
      requiredAchieved: 1,
      recommendedAchieved: 0,
    });
  });

  it('recomana practicar abans que consumir i prefereix recursos gratuïts', () => {
    const statuses = computeAllStatuses(catalog, [], [], NOW);
    const gaps = computeGaps(
      [{ competencyId: 'html', targetLevel: 1, required: true }],
      statuses,
      catalog,
    );
    const first = recommendNextSteps(gaps, statuses, catalog, {
      attempts: [],
      resourceProgress: [],
    });
    expect(first[0]).toMatchObject({ kind: 'activity', itemId: 'ex-html-1' });

    const afterExercise = recommendNextSteps(gaps, statuses, catalog, {
      attempts: [
        {
          id: 'a',
          activityId: 'ex-html-1',
          status: 'completed',
          hintsRevealed: 0,
          criteriaMet: [0],
          solutionViewed: false,
          answer: '',
          reflection: '',
          link: null,
          startedAt: NOW,
          updatedAt: NOW,
          completedAt: NOW,
        },
      ],
      resourceProgress: [],
    });
    expect(afterExercise[0]).toMatchObject({ kind: 'resource', itemId: 'r-html-free' });
  });

  it('proposa verificar amb el diagnòstic el coneixement declarat i crea itineraris de reforç', () => {
    const withQuestions = buildCatalog([
      contentPackage({
        competencies: [competency('html')],
        diagnosticQuestions: [
          {
            id: 'q1',
            competencyId: 'html',
            level: 1,
            prompt: 'Pregunta?',
            options: ['A', 'B'],
            correctOptionIndex: 0,
            explanation: 'Perquè sí.',
          },
        ],
      }),
    ]);
    const claims = [{ id: 'c', competencyId: 'html', level: 2 as const, note: '', createdAt: NOW }];
    const statuses = computeAllStatuses(withQuestions, claims, [], NOW);
    const gaps = computeGaps(
      [{ competencyId: 'html', targetLevel: 2, required: true }],
      statuses,
      withQuestions,
    );
    expect(
      recommendNextSteps(gaps, statuses, withQuestions, { attempts: [], resourceProgress: [] })[0],
    ).toMatchObject({ kind: 'diagnostic', competencyId: 'html' });
    expect(buildReinforcementTargets(statuses)).toEqual([
      { competencyId: 'html', targetLevel: 2, required: true },
    ]);
  });
});
