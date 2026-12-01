// suggestPositions (pool -> balanced position assignment) and generateSchool (seed -> full SimTeam).

import type { Character } from '../../../src/types';
import { seededDiceFaces } from '../../../src/rng/seeded';
import { autoBuild, rollSeed, type AutoBuildOptions } from './autoBuild';
import { playerName, schoolName } from './names';
import { ARCHETYPE_PLANS } from './profiles';
import type { Archetype, AutoBuildResult, Position, SeedRolls, SimTeam, Strength } from './types';
import { ARCHETYPE_IDS, POSITIONS } from './types';

export type Quotas = Record<Position, number>;
export const DEFAULT_QUOTAS: Quotas = { S: 2, WS: 5, OP: 2, MB: 4, Li: 2 };
/** How many of each position are on court; their squad slots count fully, backups at BACKUP_WEIGHT. */
export const STARTERS: Quotas = { S: 1, WS: 2, OP: 1, MB: 2, Li: 1 };
const BACKUP_WEIGHT = 0.6;
const FLEX_WEIGHT = 0.5;
/** "Also good at": positions within this many rating points of the student's best. */
const ALSO_GOOD_WITHIN = 5;

// ── Hungarian algorithm (min-cost assignment, rows <= cols) ──────────────────

export function hungarian(cost: number[][]): number[] {
  const n = cost.length;
  const m = cost[0]?.length ?? 0;
  if (n > m) throw new Error('hungarian: needs rows <= cols');
  const u = Array(n + 1).fill(0);
  const v = Array(m + 1).fill(0);
  const p = Array(m + 1).fill(0);
  const way = Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = Array(m + 1).fill(Infinity);
    const used = Array(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0);
  }
  const rowToCol = Array(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j] > 0) rowToCol[p[j] - 1] = j - 1;
  return rowToCol;
}

// ── suggestPositions ─────────────────────────────────────────────────────────

export interface StudentFit {
  seed: string;
  rolls: SeedRolls;
  /** Raw fit per position (neutral profile, best build). */
  fit: Record<Position, number>;
  /** Fit rescaled per position (50 = average optimised build, 15 per sd) — comparable across positions. */
  rating: Record<Position, number>;
  bestAt: Position;
  alsoGoodAt: Position[];
  suggested: Position | null;
}

export interface PositionSuggestion {
  quotas: Quotas;
  students: StudentFit[];
  /** seed -> suggested position (null only when the pool is larger than the squad and `fillExtras` is false). */
  assignment: Record<string, Position | null>;
  /** seeds x positions rating matrix, rows in input order, columns in POSITIONS order. */
  fitMatrix: number[][];
  /** Builds computed while scoring, keyed `${seed}|${position}` (reuse instead of rebuilding). */
  builds: Map<string, AutoBuildResult>;
}

export interface SuggestOptions {
  quotas?: Quotas;
  archetype?: Archetype;
  effort?: AutoBuildOptions['effort'];
  /** Pool larger than the quota total: also place the leftovers at their best position (default true). */
  fillExtras?: boolean;
}

export function suggestPositions(seeds: string[], options: SuggestOptions = {}): PositionSuggestion {
  const { quotas = DEFAULT_QUOTAS, archetype = 'balanced', effort = 'full', fillExtras = true } = options;
  const builds = new Map<string, AutoBuildResult>();
  const students: StudentFit[] = seeds.map((seed) => {
    const fit = {} as Record<Position, number>;
    const rating = {} as Record<Position, number>;
    for (const pos of POSITIONS) {
      const b = autoBuild(seed, pos, { archetype, effort });
      builds.set(`${seed}|${pos}`, b);
      fit[pos] = b.fit;
      rating[pos] = b.rating;
    }
    const ranked = [...POSITIONS].sort((a, b) => rating[b] - rating[a]);
    return {
      seed,
      rolls: rollSeed(seed),
      fit,
      rating,
      bestAt: ranked[0],
      alsoGoodAt: ranked.slice(1).filter((p) => rating[ranked[0]] - rating[p] <= ALSO_GOOD_WITHIN),
      suggested: null,
    };
  });

  const assigned = assignSlots(students.map((s) => s.rating), quotas, fillExtras);
  const assignment: Record<string, Position | null> = {};
  students.forEach((s, i) => {
    s.suggested = assigned[i];
    assignment[s.seed] = assigned[i];
  });
  return { quotas, students, assignment, fitMatrix: students.map((s) => POSITIONS.map((p) => s.rating[p])), builds };
}

/**
 * Maximise total (slot weight x rating). Starter slots weigh 1, backup slots
 * BACKUP_WEIGHT, so the best player at a position is never traded away just to
 * make a bench slot slightly better.
 */
export function assignSlots(ratings: Record<Position, number>[], quotas: Quotas, fillExtras = true): (Position | null)[] {
  const slots: { pos: Position | null; weight: number }[] = [];
  for (const pos of POSITIONS) {
    for (let k = 0; k < quotas[pos]; k++) slots.push({ pos, weight: k < STARTERS[pos] ? 1 : BACKUP_WEIGHT });
  }
  const n = ratings.length;
  while (slots.length < n) slots.push({ pos: null, weight: fillExtras ? FLEX_WEIGHT : 0 });
  const best = (r: Record<Position, number>) => POSITIONS.reduce((a, b) => (r[b] > r[a] ? b : a));
  // rows = students (n) <= cols = slots
  const cost = ratings.map((r) => slots.map((slot) => -slot.weight * (slot.pos ? r[slot.pos] : r[best(r)])));
  const rowToCol = hungarian(cost);
  return rowToCol.map((col, i) => {
    const slot = slots[col];
    if (slot.pos) return slot.pos;
    return fillExtras ? best(ratings[i]) : null;
  });
}

// ── generateSchool ───────────────────────────────────────────────────────────

export interface SchoolOptions {
  name?: string;
  archetype?: Archetype;
  strength?: Strength;
  quotas?: Quotas;
  /** Explicit student seeds (the user's own pool). Skips candidate generation and strength selection. */
  studentSeeds?: string[];
  /** Explicit positions per seed (the coach's choices); anything missing falls back to the suggestion. */
  positions?: Record<string, Position>;
  /** Names already used by other schools. */
  takenSchoolNames?: Set<string>;
}

export interface SchoolPlayerRecord {
  id: string;
  seed: string;
  name: string;
  number: number;
  position: Position;
  role: 'starter' | 'libero' | 'bench';
  captain: boolean;
  rating: number;
  fit: number;
  ratings: Record<Position, number>;
  rolls: SeedRolls;
  character: Character;
  rationale: string[];
}

export interface SchoolSummary {
  starterRating: number;
  rosterRating: number;
  starterHeightCm: number;
  starterSpikeReachCm: number;
  starterBlockReachCm: number;
  yearMix: Record<1 | 2 | 3, number>;
  totalAp: number;
  candidatesScreened: number;
  topAbilities: { id: string; players: number }[];
}

export interface School {
  seed: string;
  archetype: Archetype;
  strength: Strength;
  team: SimTeam;
  roster: SchoolPlayerRecord[];
  summary: SchoolSummary;
}

/** Candidate pool size, and which end of it a school of this strength recruits from. */
export const STRENGTH_RULES: Record<Strength, { candidates: number; pick: 'best' | 'worst' | 'all' }> = {
  weak: { candidates: 45, pick: 'worst' },
  'below-average': { candidates: 24, pick: 'worst' },
  average: { candidates: 15, pick: 'all' },
  strong: { candidates: 30, pick: 'best' },
  elite: { candidates: 45, pick: 'best' },
};

const SQUAD_SIZE = 15;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const round1 = (v: number) => Math.round(v * 10) / 10;

export function studentSeeds(schoolSeed: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => `${schoolSeed}/s${String(i + 1).padStart(2, '0')}`);
}

export function generateSchool(schoolSeed: string, options: SchoolOptions = {}): School {
  const archetype = options.archetype ?? ARCHETYPE_IDS[seededDiceFaces(schoolSeed, 'vm-archetype', 1, ARCHETYPE_IDS.length)[0] - 1];
  const strength = options.strength ?? 'average';
  const quotas = options.quotas ?? DEFAULT_QUOTAS;
  const name = options.name ?? schoolName(schoolSeed, options.takenSchoolNames);
  const teamId = schoolSeed.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  // 1. Who is in the squad, and where do they play?
  let seeds: string[];
  let positions: Record<string, Position | null>;
  let ratings = new Map<string, Record<Position, number>>();
  let screened: number;
  if (options.studentSeeds) {
    seeds = options.studentSeeds;
    screened = seeds.length;
    const suggestion = suggestPositions(seeds, { quotas, archetype, effort: 'fast' });
    suggestion.students.forEach((s) => ratings.set(s.seed, s.rating));
    positions = { ...suggestion.assignment, ...(options.positions ?? {}) };
  } else {
    const rule = STRENGTH_RULES[strength];
    const candidates = studentSeeds(schoolSeed, rule.candidates);
    screened = candidates.length;
    const screen = suggestPositions(candidates, { quotas, archetype, effort: 'fast', fillExtras: false });
    screen.students.forEach((s) => ratings.set(s.seed, s.rating));
    if (rule.pick === 'worst') {
      // Recruit from the bottom of the intake, then place those 15 sensibly.
      const overall = (s: StudentFit) => Math.max(...POSITIONS.map((p) => s.rating[p]));
      const kept = [...screen.students].sort((a, b) => overall(a) - overall(b) || (a.seed < b.seed ? -1 : 1)).slice(0, SQUAD_SIZE);
      seeds = candidates.filter((c) => kept.some((k) => k.seed === c));
      const placed = assignSlots(seeds.map((s) => ratings.get(s)!), quotas);
      positions = Object.fromEntries(seeds.map((s, i) => [s, placed[i]]));
    } else {
      // 'best' and 'all': the weighted assignment itself picks which candidates fill the quota slots.
      seeds = candidates.filter((c) => screen.assignment[c] !== null);
      positions = screen.assignment;
    }
  }

  // 2. Full builds, names.
  const takenFamilies = new Set<string>();
  const built = seeds.map((seed, i) => {
    const position = positions[seed] ?? 'WS';
    const id = `${teamId}-p${String(i + 1).padStart(2, '0')}`;
    const playerNameText = playerName(seed, takenFamilies);
    const build = autoBuild(seed, position, { archetype, effort: 'full', name: playerNameText, id });
    return { seed, id, build, name: playerNameText };
  });

  // 3. Lineup: 5-1, court positions 1..6 = S, WS, MB, OP, WS, MB (opposites are three apart).
  const byPos = (pos: Position) =>
    built.filter((b) => b.build.position === pos).sort((a, b) => b.build.rating - a.build.rating || b.build.sim.year - a.build.sim.year || (a.seed < b.seed ? -1 : 1));
  const usedIds = new Set<string>();
  const take = (pos: Position) => {
    let pick = byPos(pos).find((b) => !usedIds.has(b.id));
    if (!pick) {
      // No one left at this position (custom quotas): best remaining player by screening rating there.
      pick = built.filter((b) => !usedIds.has(b.id)).sort((a, b) => (ratings.get(b.seed)?.[pos] ?? 0) - (ratings.get(a.seed)?.[pos] ?? 0))[0];
    }
    if (!pick) throw new Error(`generateSchool(${schoolSeed}): not enough players for a lineup`);
    usedIds.add(pick.id);
    return pick;
  };
  const rotationOrder: Position[] = ['S', 'WS', 'MB', 'OP', 'WS', 'MB'];
  // Fill scarce single-starter roles first so fallbacks never steal a setter.
  const fillOrder = [0, 3, 2, 5, 1, 4];
  const rotationPicks: (typeof built)[number][] = Array(6);
  for (const slot of fillOrder) rotationPicks[slot] = take(rotationOrder[slot]);
  const liberoPick = byPos('Li').find((b) => !usedIds.has(b.id)) ?? null;
  if (liberoPick) usedIds.add(liberoPick.id);

  // 4. Jersey numbers: captain wears 1, then seniors first.
  const starters = new Set(rotationPicks.map((p) => p.id));
  const captain = [...rotationPicks].sort(
    (a, b) =>
      b.build.sim.year - a.build.sim.year ||
      (b.build.sim.abilities['captain-reliability'] ?? 0) - (a.build.sim.abilities['captain-reliability'] ?? 0) ||
      b.build.rating - a.build.rating ||
      (a.seed < b.seed ? -1 : 1),
  )[0];
  const numbered = [captain, ...built.filter((b) => b !== captain).sort((a, b) => b.build.sim.year - a.build.sim.year || b.build.rating - a.build.rating || (a.seed < b.seed ? -1 : 1))];
  const numberOf = new Map(numbered.map((b, i) => [b.id, i + 1]));

  const roster: SchoolPlayerRecord[] = built.map((b) => {
    b.build.sim.number = numberOf.get(b.id)!;
    return {
      id: b.id,
      seed: b.seed,
      name: b.name,
      number: b.build.sim.number,
      position: b.build.position,
      role: starters.has(b.id) ? 'starter' : liberoPick?.id === b.id ? 'libero' : 'bench',
      captain: b === captain,
      rating: b.build.rating,
      fit: b.build.fit,
      ratings: ratings.get(b.seed) ?? ({} as Record<Position, number>),
      rolls: rollSeed(b.seed),
      character: b.build.character,
      rationale: b.build.rationale,
    };
  });

  const team: SimTeam = {
    id: teamId,
    name,
    players: built.map((b) => b.build.sim),
    lineup: {
      rotation: rotationPicks.map((p) => p.id),
      libero: liberoPick?.id ?? null,
      bench: built.filter((b) => !usedIds.has(b.id)).map((b) => b.id),
    },
    tactics: ARCHETYPE_PLANS[archetype],
  };

  const startSims = rotationPicks.map((p) => p.build.sim);
  const abilityCounts = new Map<string, number>();
  for (const b of built) for (const id of Object.keys(b.build.sim.abilities)) abilityCounts.set(id, (abilityCounts.get(id) ?? 0) + 1);
  const summary: SchoolSummary = {
    starterRating: round1(mean([...rotationPicks, ...(liberoPick ? [liberoPick] : [])].map((p) => p.build.rating))),
    rosterRating: round1(mean(built.map((b) => b.build.rating))),
    starterHeightCm: round1(mean(startSims.map((s) => s.heightCm))),
    starterSpikeReachCm: round1(mean(startSims.filter((s) => s.position !== 'S').map((s) => s.spikeReachCm))),
    starterBlockReachCm: round1(mean(startSims.map((s) => s.blockReachCm))),
    yearMix: { 1: built.filter((b) => b.build.sim.year === 1).length, 2: built.filter((b) => b.build.sim.year === 2).length, 3: built.filter((b) => b.build.sim.year === 3).length },
    totalAp: built.reduce((s, b) => s + b.build.apTotal, 0),
    candidatesScreened: screened,
    topAbilities: [...abilityCounts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 8).map(([id, players]) => ({ id, players })),
  };

  return { seed: schoolSeed, archetype, strength, team, roster, summary };
}

/** Structural checks on a SimTeam: legal 5-1 order, ids resolve, nobody listed twice. */
export function verifyTeam(team: SimTeam): string[] {
  const problems: string[] = [];
  const byId = new Map(team.players.map((p) => [p.id, p]));
  const { rotation, libero, bench } = team.lineup;
  if (rotation.length !== 6) problems.push('rotation must have 6 players');
  const all = [...rotation, ...(libero ? [libero] : []), ...bench];
  if (new Set(all).size !== all.length) problems.push('a player is listed twice in the lineup');
  if (all.length !== team.players.length) problems.push('lineup does not cover the roster');
  for (const id of all) if (!byId.has(id)) problems.push(`unknown player id ${id}`);
  const posAt = (i: number) => byId.get(rotation[i])?.position;
  const pairs: [number, number, Position, Position][] = [[0, 3, 'S', 'OP'], [1, 4, 'WS', 'WS'], [2, 5, 'MB', 'MB']];
  for (const [a, b, pa, pb] of pairs) if (posAt(a) !== pa || posAt(b) !== pb) problems.push(`court positions ${a + 1}/${b + 1} should be ${pa}/${pb}, got ${posAt(a)}/${posAt(b)}`);
  if (libero && byId.get(libero)?.position !== 'Li') problems.push('libero slot is not a libero');
  const numbers = team.players.map((p) => p.number);
  if (new Set(numbers).size !== numbers.length) problems.push('duplicate jersey numbers');
  return problems;
}
