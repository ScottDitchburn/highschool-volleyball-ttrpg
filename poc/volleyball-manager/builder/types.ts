import type { Character, SkillStat } from '../../../src/types';

export type Position = 'S' | 'WS' | 'OP' | 'MB' | 'Li';
export const POSITIONS: Position[] = ['S', 'WS', 'OP', 'MB', 'Li'];

export const POSITION_NAME: Record<Position, string> = {
  S: 'Setter',
  WS: 'Wing Spiker',
  OP: 'Opposite',
  MB: 'Middle Blocker',
  Li: 'Libero',
};

export type Archetype = 'balanced' | 'iron-wall' | 'serve-receive' | 'power-offence' | 'speed-combination';
export const ARCHETYPE_IDS: Archetype[] = ['balanced', 'iron-wall', 'serve-receive', 'power-offence', 'speed-combination'];

export type Strength = 'weak' | 'below-average' | 'average' | 'strong' | 'elite';

export interface SimPlayer {
  id: string;
  name: string;
  number: number;
  position: Position;
  year: 1 | 2 | 3;
  heightCm: number;
  spikeReachCm: number;
  blockReachCm: number;
  stats: Record<SkillStat, number>;
  abilities: Record<string, number>;
  /** Choices for abilities that need them; the engine falls back to a default for anything missing. */
  choices?: SimChoices;
}

export interface SimChoices {
  'momentum-player'?: [SkillStat, SkillStat];
  /** Flexibility option ids, one per purchase: 'spin' | 'midair-rotation'. */
  flexibility?: string[];
  /** Teammate ids, one per Teammate Chemistry copy; only a partner who names this player back counts. */
  'teammate-chemistry'?: string[];
  /** Opponent player id (set per match) and the stat to reduce. */
  antagonize?: { target?: string; stat?: SkillStat };
}

export interface SimLineup {
  /** Six player ids in court positions 1 (server), 2, 3, 4, 5, 6. */
  rotation: string[];
  libero: string | null;
  bench: string[];
}

export interface SimTactics {
  offencePlan: 'quick' | 'wide' | 'combo';
  blockPlan: 'commit' | 'spread' | 'bunch';
  servePlan: 'power' | 'short' | 'target';
  receivePlan: 'deep' | 'forward' | 'shield';
}

export interface SimTeam {
  id: string;
  name: string;
  players: SimPlayer[];
  lineup: SimLineup;
  tactics: SimTactics;
}

export interface SeedRolls {
  seed: string;
  physical: [number, number];
  physicalDice: [number[], number[]];
  chips: number[];
  year: 1 | 2 | 3;
  yearBonus: number;
  experienceRoll: number;
  experienceBonus: number;
  experienceLabel: string;
  apTotal: number;
  leftHanded: boolean;
}

export interface FitBreakdown {
  stats: number;
  reach: number;
  abilities: number;
  staminaPenalty: number;
  total: number;
}

export interface AutoBuildResult {
  seed: string;
  position: Position;
  character: Character;
  sim: SimPlayer;
  rationale: string[];
  /** Position fit on the neutral (balanced, un-jittered) profile. Comparable between students. */
  fit: number;
  fitBreakdown: FitBreakdown;
  /** fit rescaled against the population of optimised builds at this position (50 = average, 15 per sd). */
  rating: number;
  /** What the optimiser actually maximised (archetype + per-student style jitter applied). */
  objective: number;
  apTotal: number;
  apSpent: number;
  apRemaining: number;
  /** Problems reported by the repo's own prereq / AP functions. Always empty for a returned build. */
  problems: string[];
}
