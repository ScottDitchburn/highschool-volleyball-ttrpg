// Position profiles, ability value tables and school archetypes — data only.
// Everything the optimiser "believes" about volleyball lives in this file.

import type { SkillStat } from '../../../src/types';
import { SKILL_STAT_NAMES } from '../../../src/types';
import type { Archetype, Position } from './types';

export interface PositionProfile {
  label: string;
  /** Relative stat priorities. Normalised to sum 10 by resolveProfile(). */
  statWeights: Record<SkillStat, number>;
  /** Fit points per 10 cm of reach above REACH_REFERENCE_CM. */
  reachWeights: { spike: number; block: number };
  /**
   * Share of the jump this position typically gets on the contacts that matter to it (the match
   * engine gives less than a full jump on quick sets and to a blocker who had to travel).
   */
  jumpShare: { spike: number; block: number };
  /** Fit points per 10 cm of height above HEIGHT_REFERENCE_CM (flat height bonuses in the engine). */
  heightWeight: number;
  /** Purchases may not push effective Stamina below this (or below the base chip if that is lower). */
  staminaFloor: number;
  /** Plain-language Height vs Vertical rule (the code evaluates both assignments and scores them). */
  physicalRule: string;
  /**
   * Marginal fit value of each tier of each ability (index 0 = Tier I, or the
   * single purchase of a non-tiered ability). Abilities not listed are never bought.
   */
  abilityValues: Record<string, number[]>;
}

export const REACH_REFERENCE_CM = 300;
export const HEIGHT_REFERENCE_CM = 178;
export const STAMINA_PENALTY_PER_POINT = 2;

/** Abilities whose value comes only from the stats / reaches they move. */
export const STAT_MOVER_IDS = [
  'quick-learner',
  'game-study',
  'training',
  'weight-lifting',
  'rest',
  'footage-maestro',
  'aggressive-spiker',
  'growth-spurt',
  'boom-jump-technique',
  'swing-block',
] as const;

/** No match-engine effect in the POC: never bought. */
export const FLAVOUR_IDS = [
  'fan',
  'aura',
  'nationally-recognized',
  'bully',
  'antagonize',
  'coaching-potential',
  'new-technique',
  'teammate-chemistry',
  'momentum-player',
  'flexibility',
] as const;

/** A player picks one serve style; the knapsack treats these as mutually exclusive. */
export const EXCLUSIVE_GROUPS: string[][] = [['jump-serve', 'jump-float-serve']];

/** Share of students who are naturally left-handed (Left Handed is creation-only and otherwise a free win). */
export const LEFT_HANDED_PERCENT = 12;

const MENTAL = [0.9, 0.4, 0.3, 0.25, 0.2];
const CAPTAIN = [1.4, 0.6, 0.5, 0.4, 0.3];

export const POSITION_PROFILES: Record<Position, PositionProfile> = {
  S: {
    label: 'Setter',
    statWeights: { Set: 3.0, IQ: 1.6, Speed: 1.2, Serve: 0.9, Stamina: 0.8, Dig: 0.7, Block: 0.6, Pass: 0.5, Spike: 0.4, Power: 0.3 },
    reachWeights: { spike: 0.2, block: 0.6 },
    jumpShare: { spike: 1, block: 0.9 },
    heightWeight: 0,
    staminaFloor: 2.0,
    physicalRule: 'Moderate: block reach matters a little (front-row setter), spike reach barely.',
    abilityValues: {
      'athletic-setting': [3.0, 1.4, 1.2, 1.0, 0.8],
      playcalling: [3.0, 1.6, 1.4],
      'setting-form': [2.2, 1.0, 0.8],
      'setter-dumps': [1.4, 0.6, 0.5, 0.4, 0.4],
      'jump-serve': [1.6, 0.7, 0.6, 0.5, 0.4],
      'jump-float-serve': [1.4, 0.6, 0.5, 0.4, 0.3],
      'overhand-pass': [0.8],
      hustle: [1.0, 0.5, 0.4, 0.3],
      'block-follow': [0.8, 0.4, 0.3, 0.3],
      'read-block': [1.0, 0.5, 0.4, 0.3, 0.3],
      'guess-blocking': [0.5],
      'form-reading': [0.8],
      'left-handed': [0.8],
      'mental-fortitude': MENTAL,
      'captain-reliability': CAPTAIN,
    },
  },
  WS: {
    label: 'Wing Spiker',
    statWeights: { Spike: 2.2, Pass: 1.6, Power: 1.2, Serve: 1.0, Dig: 1.0, Speed: 0.9, Stamina: 0.8, Block: 0.6, IQ: 0.6, Set: 0.1 },
    reachWeights: { spike: 1.4, block: 0.6 },
    jumpShare: { spike: 1, block: 0.9 },
    heightWeight: 0,
    staminaFloor: 2.0,
    physicalRule: 'Spike reach first, block reach second.',
    abilityValues: {
      'route-running-ws': [2.4, 1.2, 1.0, 0.8],
      'backrow-attack': [1.8, 1.2],
      'hitting-angles': [1.8, 0.9, 0.7, 0.6],
      'tooling-the-block': [1.6, 0.8, 0.6, 0.5, 0.4],
      'block-breaker': [1.6, 0.8, 0.7, 0.6, 0.5],
      'out-of-system-hitting': [1.6, 0.8, 0.6, 0.5],
      'jump-serve': [1.8, 0.8, 0.7, 0.6, 0.5],
      'jump-float-serve': [1.4, 0.6, 0.5, 0.4, 0.3],
      'overhand-pass': [1.0],
      hustle: [1.2, 0.6, 0.5, 0.4],
      'block-follow': [1.0, 0.5, 0.4, 0.3],
      'form-reading': [1.2],
      'read-block': [0.8, 0.4, 0.3, 0.3, 0.2],
      'guess-blocking': [0.4],
      'double-jump': [0.3, 0.2, 0.2],
      'emergency-setting': [0.5, 0.3, 0.2, 0.2],
      'left-handed': [0.6],
      'mental-fortitude': MENTAL,
      'captain-reliability': CAPTAIN,
    },
  },
  OP: {
    label: 'Opposite',
    statWeights: { Spike: 2.6, Power: 1.6, Block: 1.2, Serve: 1.1, Stamina: 0.8, Speed: 0.7, IQ: 0.6, Dig: 0.6, Pass: 0.5, Set: 0.3 },
    reachWeights: { spike: 1.4, block: 1.0 },
    jumpShare: { spike: 1, block: 0.9 },
    heightWeight: 0,
    staminaFloor: 2.0,
    physicalRule: 'Spike reach first, block reach close behind (blocks the opposing ace).',
    abilityValues: {
      'block-breaker': [2.2, 1.0, 0.9, 0.8, 0.7],
      'backrow-attack': [2.2, 1.2],
      'hitting-angles': [2.0, 1.0, 0.8, 0.6],
      'out-of-system-hitting': [2.0, 1.0, 0.8, 0.6],
      'tooling-the-block': [1.6, 0.8, 0.6, 0.5, 0.4],
      'route-running-ws': [1.6, 0.8, 0.6, 0.5],
      'jump-serve': [2.0, 0.9, 0.8, 0.7, 0.6],
      'jump-float-serve': [1.2, 0.5, 0.4, 0.4, 0.3],
      'read-block': [1.4, 0.7, 0.6, 0.5, 0.4],
      'guess-blocking': [0.8],
      'double-jump': [0.5, 0.3, 0.3],
      'left-handed': [1.6],
      'emergency-setting': [0.9, 0.4, 0.3, 0.3],
      hustle: [0.7, 0.35, 0.3, 0.25],
      'block-follow': [0.7, 0.35, 0.3, 0.25],
      'overhand-pass': [0.4],
      'mental-fortitude': MENTAL,
      'captain-reliability': CAPTAIN,
    },
  },
  MB: {
    label: 'Middle Blocker',
    statWeights: { Block: 2.8, Spike: 1.6, Speed: 1.4, IQ: 1.1, Power: 0.8, Serve: 0.7, Stamina: 0.7, Dig: 0.3, Pass: 0.3, Set: 0.3 },
    reachWeights: { spike: 1.2, block: 1.8 },
    jumpShare: { spike: 0.45, block: 0.45 },
    heightWeight: 0.8,
    staminaFloor: 1.75,
    physicalRule: 'Height first: a middle hits quicks and closes blocks on about half a jump, so standing reach counts for more than vertical; a standing reach of 250 cm also unlocks Double Jump.',
    abilityValues: {
      'read-block': [3.0, 1.4, 1.2, 1.0, 0.9],
      'route-running-mb': [2.6, 1.3, 1.1, 0.9],
      'guess-blocking': [1.6],
      'double-jump': [1.2, 0.7, 0.7],
      'standing-block': [0.9],
      'hitting-angles': [1.2, 0.6, 0.5, 0.4],
      'tooling-the-block': [0.9, 0.4, 0.3, 0.3, 0.2],
      'block-breaker': [1.0, 0.5, 0.4, 0.4, 0.3],
      'out-of-system-hitting': [0.5, 0.3, 0.2, 0.2],
      'jump-serve': [1.3, 0.6, 0.5, 0.4, 0.3],
      'jump-float-serve': [1.2, 0.5, 0.4, 0.4, 0.3],
      hustle: [0.4, 0.2, 0.2, 0.2],
      'emergency-setting': [0.3, 0.2, 0.1, 0.1],
      'left-handed': [0.5],
      'mental-fortitude': MENTAL,
      'captain-reliability': CAPTAIN,
    },
  },
  Li: {
    label: 'Libero',
    statWeights: { Dig: 2.8, Pass: 2.8, Speed: 1.4, IQ: 1.0, Stamina: 1.0, Set: 0.6, Power: 0.2, Serve: 0.1, Spike: 0.05, Block: 0.05 },
    reachWeights: { spike: 0.05, block: 0 },
    jumpShare: { spike: 1, block: 1 },
    heightWeight: 0,
    staminaFloor: 2.0,
    physicalRule: 'Largely irrelevant; reach only breaks ties.',
    abilityValues: {
      'form-reading': [3.0],
      hustle: [2.6, 1.3, 1.1, 0.9],
      'block-follow': [2.4, 1.2, 1.0, 0.9],
      'overhand-pass': [1.8],
      'emergency-setting': [1.6, 0.8, 0.6, 0.5],
      'mental-fortitude': [1.0, 0.5, 0.4, 0.3, 0.3],
      'captain-reliability': [1.0, 0.4, 0.3, 0.3, 0.2],
    },
  },
};

export interface ArchetypeDef {
  label: string;
  description: string;
  statMult: Partial<Record<SkillStat, number>>;
  reachMult: { spike?: number; block?: number };
  abilityMult: Record<string, number>;
}

export const ARCHETYPES: Record<Archetype, ArchetypeDef> = {
  balanced: { label: 'Balanced', description: 'No bias.', statMult: {}, reachMult: {}, abilityMult: {} },
  'iron-wall': {
    label: 'Iron Wall',
    description: 'Blocking school: block stat, block reach and every blocking ability are worth more.',
    statMult: { Block: 1.3 },
    reachMult: { block: 1.5 },
    abilityMult: { 'read-block': 1.6, 'guess-blocking': 1.6, 'double-jump': 1.5, 'standing-block': 1.5, 'block-follow': 1.2 },
  },
  'serve-receive': {
    label: 'Serve and Receive',
    description: 'Wins the first contact: serves, passing and floor defence are worth more.',
    statMult: { Serve: 1.3, Pass: 1.3, Dig: 1.25 },
    reachMult: {},
    abilityMult: {
      'jump-serve': 1.6,
      'jump-float-serve': 1.6,
      'overhand-pass': 1.5,
      hustle: 1.4,
      'block-follow': 1.4,
      'form-reading': 1.4,
      'mental-fortitude': 1.2,
    },
  },
  'power-offence': {
    label: 'Power Offence',
    description: 'High, heavy hitting: spike, power, spike reach and terminal-attack abilities are worth more.',
    statMult: { Spike: 1.25, Power: 1.35 },
    reachMult: { spike: 1.4 },
    abilityMult: {
      'block-breaker': 1.6,
      'hitting-angles': 1.3,
      'tooling-the-block': 1.3,
      'out-of-system-hitting': 1.4,
      'backrow-attack': 1.4,
      'jump-serve': 1.2,
    },
  },
  'speed-combination': {
    label: 'Speed Combination',
    description: 'Fast multi-route offence: speed, IQ, route running and the setter kit are worth more.',
    statMult: { Speed: 1.35, IQ: 1.25 },
    reachMult: {},
    abilityMult: {
      'route-running-ws': 1.6,
      'route-running-mb': 1.6,
      playcalling: 1.4,
      'athletic-setting': 1.4,
      'setting-form': 1.3,
      'backrow-attack': 1.3,
      'setter-dumps': 1.2,
    },
  },
};

/** House plans a generated school plays by default (rock-paper-scissors tactics). */
export const ARCHETYPE_PLANS: Record<Archetype, { offencePlan: 'quick' | 'wide' | 'combo'; blockPlan: 'commit' | 'spread' | 'bunch'; servePlan: 'power' | 'short' | 'target'; receivePlan: 'deep' | 'forward' | 'shield' }> = {
  balanced: { offencePlan: 'wide', blockPlan: 'commit', servePlan: 'target', receivePlan: 'deep' },
  'iron-wall': { offencePlan: 'wide', blockPlan: 'bunch', servePlan: 'short', receivePlan: 'deep' },
  'serve-receive': { offencePlan: 'wide', blockPlan: 'spread', servePlan: 'power', receivePlan: 'forward' },
  'power-offence': { offencePlan: 'combo', blockPlan: 'commit', servePlan: 'power', receivePlan: 'shield' },
  'speed-combination': { offencePlan: 'quick', blockPlan: 'spread', servePlan: 'short', receivePlan: 'forward' },
};

export interface ResolvedProfile {
  position: Position;
  archetype: Archetype;
  /** Indexed like SKILL_STAT_NAMES; sums to 10. */
  w: number[];
  reach: { spike: number; block: number; height: number };
  jump: { spike: number; block: number };
  staminaFloor: number;
  abilityValues: Record<string, number[]>;
}

/** Fit points from the body: reaches at the position's usual share of a jump, plus flat height value. */
export function physicalFit(profile: ResolvedProfile, heightCm: number, spikeReachCm: number, blockReachCm: number): number {
  const standing = 1.3 * heightCm;
  const spike = standing + profile.jump.spike * (spikeReachCm - standing);
  const block = standing + profile.jump.block * (blockReachCm - standing);
  return (
    (profile.reach.spike * (spike - REACH_REFERENCE_CM) +
      profile.reach.block * (block - REACH_REFERENCE_CM) +
      profile.reach.height * (heightCm - HEIGHT_REFERENCE_CM)) /
    10
  );
}

/**
 * Position profile with an archetype's multipliers applied and stat weights
 * normalised to sum 10. `styleFactor` (per ability, around 1) is the
 * per-student taste jitter used only while optimising.
 */
export function resolveProfile(
  position: Position,
  archetype: Archetype = 'balanced',
  styleFactor?: (abilityId: string) => number,
): ResolvedProfile {
  const base = POSITION_PROFILES[position];
  const arch = ARCHETYPES[archetype];
  const raw = SKILL_STAT_NAMES.map((s) => base.statWeights[s] * (arch.statMult[s] ?? 1));
  const sum = raw.reduce((a, b) => a + b, 0);
  const abilityValues: Record<string, number[]> = {};
  for (const [id, values] of Object.entries(base.abilityValues)) {
    const mult = (arch.abilityMult[id] ?? 1) * (styleFactor ? styleFactor(id) : 1);
    abilityValues[id] = values.map((v) => v * mult);
  }
  return {
    position,
    archetype,
    w: raw.map((x) => (x * 10) / sum),
    reach: {
      spike: base.reachWeights.spike * (arch.reachMult.spike ?? 1),
      block: base.reachWeights.block * (arch.reachMult.block ?? 1),
      height: base.heightWeight * (arch.reachMult.block ?? 1),
    },
    jump: base.jumpShare,
    staminaFloor: base.staminaFloor,
    abilityValues,
  };
}
