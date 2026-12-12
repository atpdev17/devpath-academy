/** Five-level competency scale shared by every specialty. */
export const COMPETENCY_LEVELS = [0, 1, 2, 3, 4] as const;
export type CompetencyLevel = (typeof COMPETENCY_LEVELS)[number];
/** Levels that can be targeted or evidenced (0 means "no knowledge"). */
export type PositiveLevel = Exclude<CompetencyLevel, 0>;

export interface LevelDefinition {
  level: CompetencyLevel;
  name: string;
  /** Generic observable behaviours; competencies may add specific criteria per level. */
  observableCriteria: string[];
}

export const LEVEL_DEFINITIONS: readonly LevelDefinition[] = [
  {
    level: 0,
    name: 'Sense coneixements',
    observableCriteria: [
      'No reconeix els conceptes bàsics ni el vocabulari de la competència.',
      'No pot completar cap tasca relacionada sense una guia pas a pas.',
    ],
  },
  {
    level: 1,
    name: 'Principiant',
    observableCriteria: [
      'Explica amb paraules pròpies els conceptes i termes principals.',
      'Reprodueix exemples guiats i identifica errors evidents.',
    ],
  },
  {
    level: 2,
    name: 'Bàsic',
    observableCriteria: [
      'Resol exercicis senzills de manera autònoma amb ajuda de la documentació.',
      'Aplica els conceptes en un cas nou similar als ja practicats.',
    ],
  },
  {
    level: 3,
    name: 'Intermedi',
    observableCriteria: [
      'Resol problemes no guiats i justifica les decisions preses.',
      'Diagnostica i corregeix errors propis amb eines adequades.',
      'Integra la competència en un projecte funcional.',
    ],
  },
  {
    level: 4,
    name: 'Avançat',
    observableCriteria: [
      'Dissenya solucions completes i n’avalua alternatives i riscos.',
      'Revisa el treball d’altres i proposa millores fonamentades.',
      'Demostra la competència en un projecte públic o de portafolis amb resultats verificables.',
    ],
  },
];

export function isCompetencyLevel(value: unknown): value is CompetencyLevel {
  return typeof value === 'number' && (COMPETENCY_LEVELS as readonly number[]).includes(value);
}

export function isPositiveLevel(value: unknown): value is PositiveLevel {
  return isCompetencyLevel(value) && value > 0;
}

export function levelName(level: CompetencyLevel): string {
  return LEVEL_DEFINITIONS[level]?.name ?? String(level);
}
