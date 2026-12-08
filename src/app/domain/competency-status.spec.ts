import {
  activeEvidence,
  computeCompetencyStatus,
  computeVerifiedLevel,
  latestClaimLevel,
} from './competency-status';
import { competency, evidence } from './testing/fixtures';

describe('competency status', () => {
  it('no verifica cap nivell amb recursos consultats ni coneixement declarat', () => {
    const items = [
      evidence('c', 'resource-consulted', 4),
      evidence('c', 'resource-consulted', 4),
      evidence('c', 'self-declared', 4),
    ];
    expect(computeVerifiedLevel(items)).toBe(0);
  });

  it('verifica els nivells 1-2 amb dues respostes correctes o un exercici', () => {
    expect(computeVerifiedLevel([evidence('c', 'assessment', 2)])).toBe(0);
    expect(
      computeVerifiedLevel([evidence('c', 'assessment', 2), evidence('c', 'assessment', 1)]),
    ).toBe(1);
    expect(
      computeVerifiedLevel([evidence('c', 'assessment', 2), evidence('c', 'assessment', 2)]),
    ).toBe(2);
    expect(computeVerifiedLevel([evidence('c', 'exercise', 2)])).toBe(2);
  });

  it('exigeix pràctica per al nivell 3 i un projecte per al nivell 4', () => {
    const assessments = [1, 2, 3, 4].map(() => evidence('c', 'assessment', 3));
    expect(computeVerifiedLevel(assessments)).toBe(2);
    expect(computeVerifiedLevel([evidence('c', 'exercise', 3), evidence('c', 'exercise', 3)])).toBe(
      3,
    );
    expect(
      computeVerifiedLevel([
        evidence('c', 'exercise', 4),
        evidence('c', 'exercise', 4),
        evidence('c', 'exercise', 4),
      ]),
    ).toBe(3);
    expect(computeVerifiedLevel([evidence('c', 'project', 4), evidence('c', 'project', 4)])).toBe(
      4,
    );
  });

  it('conserva l’historial però ignora evidències substituïdes o retirades', () => {
    const original = evidence('c', 'exercise', 3);
    const correction = evidence('c', 'exercise', 1, { supersedesId: original.id });
    const withdrawal = evidence('c', 'exercise', 1, {
      supersedesId: correction.id,
      withdrawn: true,
    });
    expect(activeEvidence([original, correction])).toEqual([correction]);
    expect(computeVerifiedLevel([original, correction])).toBe(1);
    expect(activeEvidence([original, correction, withdrawal])).toEqual([]);
  });

  it('usa el nivell declarat més recent i el compara amb el verificat', () => {
    const claims = [
      {
        id: 'a',
        competencyId: 'c',
        level: 3 as const,
        note: '',
        createdAt: new Date('2026-01-01'),
      },
      {
        id: 'b',
        competencyId: 'c',
        level: 2 as const,
        note: '',
        createdAt: new Date('2026-02-01'),
      },
    ];
    expect(latestClaimLevel(claims)).toBe(2);
    const status = computeCompetencyStatus(
      competency('c'),
      claims,
      [evidence('c', 'assessment', 1)],
      new Date('2026-06-02'),
    );
    expect(status).toMatchObject({
      declaredLevel: 2,
      verifiedLevel: 0,
      effectiveLevel: 2,
      declaredAboveVerified: true,
    });
  });

  it('marca per repassar el coneixement verificat sense evidències recents', () => {
    const items = [evidence('c', 'exercise', 2, { createdAt: new Date('2026-01-01') })];
    const fresh = computeCompetencyStatus(competency('c'), [], items, new Date('2026-03-01'));
    const old = computeCompetencyStatus(competency('c'), [], items, new Date('2026-12-01'));
    expect(fresh.needsReview).toBe(false);
    expect(old.needsReview).toBe(true);
    expect(old.completedExercises).toBe(1);
  });
});
