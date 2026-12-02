// autoBuild(seed, position): deterministic "best build for this position" from a seeded student.
//
// Rules come from the repo: seeded rolls (src/rng/seeded), ability data
// (src/data/abilities), effects (src/engine/effects), prereqs + AP
// (src/engine/prereqEngine, apEngine). The search below uses a fast integer
// mirror of the stat arithmetic (quarter-point units) and every returned build
// is then re-verified, purchase by purchase, with the repo's own functions.

import type {
  Ability,
  Character,
  Effect,
  OptionEffect,
  Prereq,
  SelectedAbility,
  SkillStat,
  SkillStats,
  PreferredPosition,
} from '../../../src/types';
import { SKILL_STAT_NAMES, makePhysicalAttributes, experienceFromRoll } from '../../../src/types';
import { ABILITY_MAP } from '../../../src/data/abilities';
import { applyStatEffects, applyDerivedEffects, instanceNeedsChooser, STAT_FLOOR } from '../../../src/engine/effects';
import { cumulativeCost, evaluateAbility, findIneligibleAbilities } from '../../../src/engine/prereqEngine';
import { apIncomeTotal, apRemaining, computeAPBudget } from '../../../src/engine/apEngine';
import {
  seededPhysicalRoll,
  seededSkillChip,
  seededYear,
  seededYearBonus,
  seededExperienceRoll,
  seededTraits,
  seededDiceFaces,
} from '../../../src/rng/seeded';

import type { Archetype, AutoBuildResult, FitBreakdown, Position, SeedRolls, SimChoices, SimPlayer } from './types';
import { POSITION_NAME } from './types';
import {
  EXCLUSIVE_GROUPS,
  LEFT_HANDED_PERCENT,
  POSITION_PROFILES,
  physicalFit,
  STAMINA_PENALTY_PER_POINT,
  STAT_MOVER_IDS,
  resolveProfile,
  type ResolvedProfile,
} from './profiles';
import { CALIBRATION } from './calibration';

// ── Shared helpers ───────────────────────────────────────────────────────────

const N_STATS = SKILL_STAT_NAMES.length;
const IDX = Object.fromEntries(SKILL_STAT_NAMES.map((s, i) => [s, i])) as Record<SkillStat, number>;
const STA = IDX.Stamina;
const FLOOR_Q = Math.round(STAT_FLOOR * 4);
const fmt = (v: number) => v.toFixed(2);
const fmtQ = (q: number) => (q / 4).toFixed(2);
const cm = (v: number) => (Math.round(v * 10) / 10).toString();

export function rollSeed(seed: string): SeedRolls {
  const a = seededPhysicalRoll(seed, 0);
  const b = seededPhysicalRoll(seed, 1);
  const year = seededYear(seed);
  const yb = seededYearBonus(seed, year);
  const exp = experienceFromRoll(seededExperienceRoll(seed).roll);
  return {
    seed,
    physical: [a.total, b.total],
    physicalDice: [a.dice, b.dice],
    chips: Array.from({ length: 10 }, (_, i) => seededSkillChip(seed, i).value),
    year,
    yearBonus: yb.bonus,
    experienceRoll: exp.roll,
    experienceBonus: exp.bonus,
    experienceLabel: exp.label,
    apTotal: 10 + yb.bonus + exp.bonus,
    leftHanded: seededDiceFaces(seed, 'vm-handedness', 1, 100)[0] <= LEFT_HANDED_PERCENT,
  };
}

/** Per-student taste: each ability's value is scaled by 1 +/- jitter, derived from the seed. */
function styleFactorFor(seed: string, jitter: number): (id: string) => number {
  const cache = new Map<string, number>();
  return (id) => {
    let f = cache.get(id);
    if (f === undefined) {
      const r = (seededDiceFaces(seed, `vm-style-${id}`, 1, 1000)[0] - 0.5) / 1000;
      f = 1 + jitter * (2 * r - 1);
      cache.set(id, f);
    }
    return f;
  };
}

export function ratingFromFit(position: Position, fit: number): number {
  const c = CALIBRATION[position];
  return Math.round((50 + (15 * (fit - c.mean)) / c.sd) * 10) / 10;
}

// ── Fit of any finished character (uses the repo's effect functions) ─────────

function abilityTiers(character: Character): Map<string, number> {
  const owned = new Map<string, number>();
  for (const sel of character.selectedAbilities) {
    const ability = ABILITY_MAP[sel.abilityId];
    if (!ability) continue;
    const tiered = !!ability.tiers?.length;
    const prev = owned.get(sel.abilityId) ?? 0;
    owned.set(sel.abilityId, tiered ? Math.max(prev, sel.tier) : prev + 1);
  }
  return owned;
}

function abilityValue(profile: ResolvedProfile, owned: Map<string, number>): number {
  const valueOf = (id: string): number => {
    const tier = owned.get(id);
    const values = profile.abilityValues[id];
    if (!tier || !values) return 0;
    let v = 0;
    for (let t = 0; t < Math.min(tier, values.length); t++) v += values[t];
    return v;
  };
  const grouped = new Set(EXCLUSIVE_GROUPS.flat());
  let total = 0;
  for (const id of owned.keys()) if (!grouped.has(id)) total += valueOf(id);
  for (const group of EXCLUSIVE_GROUPS) total += Math.max(...group.map(valueOf));
  return total;
}

/** Position fit of a complete character on the given profile (default: neutral balanced profile). */
export function fitOfCharacter(character: Character, position: Position, archetype: Archetype = 'balanced'): FitBreakdown {
  const profile = resolveProfile(position, archetype);
  if (!character.skills || !character.physical) throw new Error('fitOfCharacter needs a complete character');
  const eff = applyStatEffects(character, character.skills);
  const reaches = applyDerivedEffects(character)!;
  let stats = 0;
  SKILL_STAT_NAMES.forEach((s, i) => (stats += profile.w[i] * eff[s]));
  const reach = physicalFit(profile, reaches.effectiveHeightCm, reaches.spikingReachCm, reaches.blockingReachCm);
  const staminaPenalty = STAMINA_PENALTY_PER_POINT * Math.max(0, profile.staminaFloor - eff.Stamina);
  const abilities = abilityValue(profile, abilityTiers(character));
  return { stats, reach, abilities, staminaPenalty, total: stats + reach + abilities - staminaPenalty };
}

// ── Fast prereq evaluation on integer state ──────────────────────────────────

interface FastState {
  q: number[]; // effective stats in quarter points
  standing: number;
  spike: number;
  block: number;
  year: number;
}

/** `ability`-kind prereqs are resolved structurally by the knapsack slots, so they pass here. */
function prereqMet(p: Prereq, st: FastState): boolean {
  switch (p.kind) {
    case 'stat':
      return st.q[IDX[p.stat]] >= p.min * 4;
    case 'statAny':
      return Math.max(...st.q) >= p.min * 4;
    case 'noStatAtLeast':
      return Math.max(...st.q) < p.min * 4;
    case 'derived':
      return (p.metric === 'standingReach' ? st.standing : p.metric === 'spikingReach' ? st.spike : st.block) >= p.min;
    case 'ability':
      return true;
    case 'meta':
      if (p.flag === 'creationOnly') return true;
      if (p.flag === 'yearlyOnly') return false;
      if (p.flag === 'notFirstYear') return st.year > 1;
      return st.year === 3;
    case 'or':
      return p.any.some((sub) => prereqMet(sub, st));
  }
}

// ── Stat-mover actions, expanded from the ability data ───────────────────────

interface MoverAction {
  abilityId: string;
  group: number;
  chooser: Record<number, SkillStat | string>;
  cost: number;
  dq: number[];
  heightCm: number;
  vertCm: number;
  spikeCm: number;
  coef: number | null;
}
interface MoverGroup {
  abilityId: string;
  cap: number;
  actions: number[];
  prereqs: Prereq[]; // excluding the Quick Learner acquisition gate, handled separately
  gate: number | null; // noStatAtLeast threshold in quarters
}

const MOVER_ACTIONS: MoverAction[] = [];
const MOVER_GROUPS: MoverGroup[] = [];

function applyLeafEffect(a: MoverAction, e: Effect | OptionEffect, stat?: SkillStat) {
  switch (e.kind) {
    case 'statDelta': {
      const target = stat ?? e.stat;
      if (target) a.dq[IDX[target]] += Math.round(e.delta * 4);
      break;
    }
    case 'heightDelta':
      a.heightCm += e.cm;
      break;
    case 'verticalDelta':
      a.vertCm += e.cm;
      break;
    case 'spikingReachDelta':
      a.spikeCm += e.cm;
      break;
    case 'overrideBlockingCoef':
      a.coef = e.value;
      break;
    default:
      break;
  }
}

(function buildMovers() {
  STAT_MOVER_IDS.forEach((id, g) => {
    const ability = ABILITY_MAP[id];
    if (!ability) throw new Error(`Unknown stat mover ${id}`);
    const group: MoverGroup = {
      abilityId: id,
      cap: ability.repeatable ? Infinity : ability.maxTimes ?? 1,
      actions: [],
      prereqs: ability.prereqs.filter((p) => p.kind !== 'noStatAtLeast'),
      gate: null,
    };
    const gate = ability.prereqs.find((p) => p.kind === 'noStatAtLeast');
    if (gate && gate.kind === 'noStatAtLeast') group.gate = gate.min * 4;

    let variants: MoverAction[] = [
      { abilityId: id, group: g, chooser: {}, cost: ability.baseCost, dq: Array(N_STATS).fill(0), heightCm: 0, vertCm: 0, spikeCm: 0, coef: null },
    ];
    (ability.effects ?? []).forEach((effect, index) => {
      const next: MoverAction[] = [];
      for (const v of variants) {
        const clone = (): MoverAction => ({ ...v, chooser: { ...v.chooser }, dq: [...v.dq] });
        if (effect.kind === 'optionChoice') {
          for (const option of effect.options) {
            const c = clone();
            c.chooser[index] = option.id;
            for (const inner of option.effects ?? []) applyLeafEffect(c, inner);
            next.push(c);
          }
        } else if (effect.kind === 'statDelta' && effect.choose) {
          if (!Array.isArray(effect.choose)) throw new Error(`${id}: open chooser not supported for stat movers`);
          for (const stat of effect.choose) {
            const c = clone();
            c.chooser[index] = stat;
            applyLeafEffect(c, effect, stat);
            next.push(c);
          }
        } else {
          const c = clone();
          applyLeafEffect(c, effect);
          next.push(c);
        }
      }
      variants = next;
    });
    for (const v of variants) {
      group.actions.push(MOVER_ACTIONS.length);
      MOVER_ACTIONS.push(v);
    }
    MOVER_GROUPS.push(group);
  });
})();

const N_ACTIONS = MOVER_ACTIONS.length;
/** Non-zero stat deltas per action as flat [statIndex, quarters, ...]. */
const ACTION_PAIRS: number[][] = MOVER_ACTIONS.map((act) => act.dq.flatMap((d, i) => (d ? [i, d] : [])));
/** Fixed pseudo-random weights: a multiset of actions hashes to the exact sum of its members' weights. */
const ACTION_HASH: number[] = MOVER_ACTIONS.map((_, a) => seededDiceFaces('vm-zobrist', `a${a}`, 1, 2 ** 40)[0]);
const MOVER_SET = new Set<string>(STAT_MOVER_IDS);

// ── Knapsack over the non-stat abilities ─────────────────────────────────────

interface Purchase {
  abilityId: string;
  tier: number; // SelectedAbility.tier convention: 1-based for tiered abilities, 0 otherwise
}
interface SlotOption {
  purchases: Purchase[];
  cost: number;
  value: number;
  need: number; // bitmask of abilities whose prereqs must hold
}
interface Slot {
  options: SlotOption[];
}
interface Knapsack {
  best: Float64Array;
  choice: Int8Array[]; // per slot, per budget: option index or -1
}

interface PhysOpt {
  heightRoll: number;
  verticalRoll: number;
  heightCm: number;
  verticalCm: number;
}

interface Ctx {
  profile: ResolvedProfile;
  rolls: SeedRolls;
  budget: number;
  slots: Slot[];
  bitAbilities: Ability[];
  /** Per bit: flat [statIndex, minQuarter, ...] pairs plus any non-stat prereqs. */
  bitReqs: { simple: number[]; complex: Prereq[] }[];
  /** Stat-mover actions worth expanding for this profile. */
  actions: number[];
  knapCache: Map<number, Knapsack>;
}

function tierOptions(ability: Ability, values: number[], bit: number): SlotOption[] {
  const tiered = !!ability.tiers?.length;
  const maxTier = tiered ? Math.min(ability.tiers!.length, values.length) : 1;
  const out: SlotOption[] = [];
  let value = 0;
  for (let t = 1; t <= maxTier; t++) {
    value += values[t - 1];
    const selTier = tiered ? t : 0;
    out.push({ purchases: [{ abilityId: ability.id, tier: selTier }], cost: cumulativeCost(ability, selTier), value, need: 1 << bit });
  }
  return out;
}

function makeCtx(profile: ResolvedProfile, rolls: SeedRolls): Ctx {
  const bitAbilities: Ability[] = [];
  const bitOf = new Map<string, number>();
  const ids = Object.keys(profile.abilityValues).filter((id) => {
    if (MOVER_SET.has(id)) return false;
    const ability = ABILITY_MAP[id];
    if (!ability) throw new Error(`Profile references unknown ability ${id}`);
    if (id === 'left-handed' && !rolls.leftHanded) return false;
    return true;
  });
  for (const id of ids) {
    bitOf.set(id, bitAbilities.length);
    bitAbilities.push(ABILITY_MAP[id]);
  }
  if (bitAbilities.length > 30) throw new Error('Too many abilities for a 31-bit mask');

  const slots: Slot[] = [];
  const used = new Set<string>();
  // Abilities that require another ability at a tier become extra options on that ability's slot.
  const dependents = new Map<string, { ability: Ability; minTier: number }[]>();
  for (const id of ids) {
    const dep = ABILITY_MAP[id].prereqs.find((p) => p.kind === 'ability');
    if (dep && dep.kind === 'ability') {
      if (!bitOf.has(dep.id)) {
        used.add(id); // prerequisite ability not valued for this position: unreachable
        continue;
      }
      const list = dependents.get(dep.id) ?? [];
      list.push({ ability: ABILITY_MAP[id], minTier: dep.minTier ?? 1 });
      dependents.set(dep.id, list);
      used.add(id);
    }
  }
  const optionsFor = (id: string): SlotOption[] => {
    const options = tierOptions(ABILITY_MAP[id], profile.abilityValues[id], bitOf.get(id)!);
    for (const { ability, minTier } of dependents.get(id) ?? []) {
      const extra = tierOptions(ability, profile.abilityValues[ability.id], bitOf.get(ability.id)!);
      for (const base of options.filter((o) => o.purchases[0].tier >= minTier)) {
        for (const e of extra) {
          options.push({
            purchases: [...base.purchases, ...e.purchases],
            cost: base.cost + e.cost,
            value: base.value + e.value,
            need: base.need | e.need,
          });
        }
      }
    }
    return options;
  };
  for (const group of EXCLUSIVE_GROUPS) {
    const members = group.filter((id) => bitOf.has(id) && !used.has(id));
    if (members.length === 0) continue;
    slots.push({ options: members.flatMap(optionsFor) });
    members.forEach((id) => used.add(id));
  }
  for (const id of ids) {
    if (used.has(id)) continue;
    slots.push({ options: optionsFor(id) });
  }
  const bitReqs = bitAbilities.map((ability) => {
    const simple: number[] = [];
    const complex: Prereq[] = [];
    for (const p of ability.prereqs) {
      if (p.kind === 'stat') simple.push(IDX[p.stat], p.min * 4);
      else if (p.kind !== 'ability') complex.push(p);
    }
    return { simple, complex };
  });

  // Skip stat movers that cannot matter here: a raise on a stat with almost no weight that no
  // relevant prereq mentions, or centimetres for a position that neither uses reach nor has a reach prereq.
  const relevant = new Set<number>();
  profile.w.forEach((w, i) => w >= 0.4 && relevant.add(i));
  const noteStats = (prereqs: Prereq[]) => {
    for (const p of prereqs) {
      if (p.kind === 'stat') relevant.add(IDX[p.stat]);
      else if (p.kind === 'or') noteStats(p.any);
    }
  };
  bitAbilities.forEach((a) => noteStats(a.prereqs));
  MOVER_GROUPS.forEach((g) => noteStats(g.prereqs));
  const reachMatters =
    profile.reach.spike + profile.reach.block + profile.reach.height >= 0.3 || bitAbilities.some((a) => a.prereqs.some((p) => p.kind === 'derived'));
  const actions: number[] = [];
  MOVER_ACTIONS.forEach((act, a) => {
    const physical = act.heightCm || act.vertCm || act.spikeCm || act.coef !== null;
    if (act.dq.some((d, i) => d > 0 && relevant.has(i)) || (physical && reachMatters)) actions.push(a);
  });

  return { profile, rolls, budget: rolls.apTotal, slots, bitAbilities, bitReqs, actions, knapCache: new Map() };
}

function knapsack(ctx: Ctx, mask: number): Knapsack {
  const hit = ctx.knapCache.get(mask);
  if (hit) return hit;
  const B = ctx.budget;
  let best = new Float64Array(B + 1);
  const choice: Int8Array[] = [];
  for (const slot of ctx.slots) {
    const next = Float64Array.from(best);
    const pick = new Int8Array(B + 1).fill(-1);
    slot.options.forEach((opt, oi) => {
      if ((opt.need & mask) !== opt.need) return;
      for (let b = opt.cost; b <= B; b++) {
        const v = best[b - opt.cost] + opt.value;
        if (v > next[b] + 1e-9) {
          next[b] = v;
          pick[b] = oi;
        }
      }
    });
    best = next;
    choice.push(pick);
  }
  const out = { best, choice };
  ctx.knapCache.set(mask, out);
  return out;
}

function knapsackPurchases(ctx: Ctx, mask: number, budget: number): { purchases: Purchase[]; cost: number } {
  const { choice } = knapsack(ctx, mask);
  const purchases: Purchase[] = [];
  let b = budget;
  let cost = 0;
  for (let s = ctx.slots.length - 1; s >= 0; s--) {
    const oi = choice[s][b];
    if (oi < 0) continue;
    const opt = ctx.slots[s].options[oi];
    purchases.unshift(...opt.purchases);
    b -= opt.cost;
    cost += opt.cost;
  }
  return { purchases, cost };
}

function eligibilityMask(ctx: Ctx, st: FastState): number {
  let mask = 0;
  const q = st.q;
  outer: for (let i = 0; i < ctx.bitReqs.length; i++) {
    const { simple, complex } = ctx.bitReqs[i];
    for (let k = 0; k < simple.length; k += 2) if (q[simple[k]] < simple[k + 1]) continue outer;
    for (const p of complex) if (!prereqMet(p, st)) continue outer;
    mask |= 1 << i;
  }
  return mask;
}

// ── Node evaluation (a multiset of stat-mover purchases on top of a base) ────

interface NodeEval {
  /** False only for a Stamina shortfall, which a later Rest can repair (kept in the beam, never returned). */
  legal: boolean;
  key?: number;
  counts: number[];
  spent: number;
  score: number;
  mask: number;
  eff: number[];
  heightCm: number;
  verticalCm: number;
  spikeReach: number;
  blockReach: number;
}

function linearScore(profile: ResolvedProfile, eff: number[], heightCm: number, spikeReach: number, blockReach: number): number {
  let s = 0;
  for (let i = 0; i < N_STATS; i++) s += profile.w[i] * eff[i];
  s /= 4;
  s += physicalFit(profile, heightCm, spikeReach, blockReach);
  s -= STAMINA_PENALTY_PER_POINT * Math.max(0, profile.staminaFloor - eff[STA] / 4);
  return s;
}

function evalNode(ctx: Ctx, baseQ: number[], phys: PhysOpt, counts: number[]): NodeEval | null {
  const q = baseQ.slice();
  let h = phys.heightCm;
  let v = phys.verticalCm;
  let sp = 0;
  let coef = 0.85;
  let spent = 0;
  for (let a = 0; a < N_ACTIONS; a++) {
    const n = counts[a];
    if (!n) continue;
    const act = MOVER_ACTIONS[a];
    const pairs = ACTION_PAIRS[a];
    for (let k = 0; k < pairs.length; k += 2) q[pairs[k]] += n * pairs[k + 1];
    h += n * act.heightCm;
    v += n * act.vertCm;
    sp += n * act.spikeCm;
    if (act.coef !== null) coef = act.coef;
    spent += n * act.cost;
  }
  if (spent > ctx.budget) return null;
  const eff = q.slice();
  for (let i = 0; i < N_STATS; i++) if (eff[i] < FLOOR_Q) eff[i] = FLOOR_Q;

  // Stamina may not be driven below the position floor (or below the base chip, if that is already lower).
  const staMin = Math.min(Math.round(ctx.profile.staminaFloor * 4), baseQ[STA]);
  const staminaDebt = Math.max(0, staMin - eff[STA]);

  const st: FastState = { q: eff, standing: 1.3 * h, spike: 1.3 * h + v + sp, block: 1.3 * h + coef * v, year: ctx.rolls.year };

  for (const group of MOVER_GROUPS) {
    let total = 0;
    for (const a of group.actions) total += counts[a];
    if (total === 0) continue;
    if (total > group.cap) return null;
    if (group.gate !== null) {
      // Acquisition gate (Quick Learner): bought first, in an order where at most the
      // final copy lifts a stat to the threshold. Needs every base stat below it.
      for (let i = 0; i < N_STATS; i++) if (baseQ[i] >= group.gate) return null;
      let crossings = 0;
      for (const a of group.actions) {
        if (!counts[a]) continue;
        const act = MOVER_ACTIONS[a];
        for (let i = 0; i < N_STATS; i++) {
          if (act.dq[i] > 0) crossings += Math.max(0, baseQ[i] + counts[a] * act.dq[i] - (group.gate - 1));
        }
      }
      if (crossings > 1) return null;
    }
    if (group.prereqs.length) {
      for (const a of group.actions) {
        if (!counts[a]) continue;
        // A purchase cannot satisfy its own prereq: test against the state without one copy's gains.
        const act = MOVER_ACTIONS[a];
        const pre = { ...st, q: eff.map((x, i) => (act.dq[i] > 0 ? Math.max(FLOOR_Q, q[i] - act.dq[i]) : x)) };
        for (const p of group.prereqs) if (!prereqMet(p, pre)) return null;
        // ...and it must still hold in the final state (the repo's validation sweep checks that).
        for (const p of group.prereqs) if (!prereqMet(p, st)) return null;
      }
    }
  }

  const mask = eligibilityMask(ctx, st);
  const score = linearScore(ctx.profile, eff, h, st.spike, st.block) + knapsack(ctx, mask).best[ctx.budget - spent] - 0.5 * staminaDebt;
  return { legal: staminaDebt === 0, counts, spent, score, mask, eff, heightCm: h, verticalCm: v, spikeReach: st.spike, blockReach: st.block };
}

/** Beam search over stat-mover multisets; each node is scored with the exact knapsack fill of the remaining AP. */
function beamSearch(ctx: Ctx, baseQ: number[], phys: PhysOpt, width: number, keep = 4): NodeEval[] {
  const root = evalNode(ctx, baseQ, phys, Array(N_ACTIONS).fill(0));
  if (!root) throw new Error('Root build is illegal');
  root.key = 0;
  let beam: NodeEval[] = [root];
  const top: NodeEval[] = [root];
  const seen = new Set<number>([root.key]);
  const byScore = (x: NodeEval, y: NodeEval) => y.score - x.score || x.spent - y.spent || x.key! - y.key!;
  while (beam.length) {
    const children: NodeEval[] = [];
    for (const node of beam) {
      const parentKey = node.key!;
      for (const a of ctx.actions) {
        if (node.spent + MOVER_ACTIONS[a].cost > ctx.budget) continue;
        const key = parentKey + ACTION_HASH[a];
        if (seen.has(key)) continue;
        seen.add(key);
        const counts = node.counts.slice();
        counts[a]++;
        const child = evalNode(ctx, baseQ, phys, counts);
        if (child) {
          child.key = key;
          children.push(child);
        }
      }
    }
    children.sort(byScore);
    beam = children.slice(0, width);
    let kept = 0;
    for (const c of beam) {
      if (!c.legal) continue;
      top.push(c);
      if (++kept >= keep) break;
    }
  }
  top.sort(byScore);
  return top.slice(0, keep);
}

/** Exhaustive search over stat-mover multisets — test oracle for small budgets only. */
export function exhaustiveBestScore(seed: string, position: Position, baseStats: SkillStats, heightRoll: number, verticalRoll: number): number {
  const rolls = rollSeed(seed);
  const ctx = makeCtx(resolveProfile(position), rolls);
  const phys = physOpt(heightRoll, verticalRoll);
  const baseQ = SKILL_STAT_NAMES.map((s) => Math.round(baseStats[s] * 4));
  let best = -Infinity;
  const counts = Array(N_ACTIONS).fill(0);
  const rec = (from: number, spent: number) => {
    const node = evalNode(ctx, baseQ, phys, counts);
    // Illegal nodes are still expanded: a later Rest or Game Study can make them legal.
    if (node && node.legal && node.score > best) best = node.score;
    for (let a = from; a < N_ACTIONS; a++) {
      if (spent + MOVER_ACTIONS[a].cost > ctx.budget) continue;
      counts[a]++;
      rec(a, spent + MOVER_ACTIONS[a].cost);
      counts[a]--;
    }
  };
  rec(0, 0);
  return best;
}

/** Beam score for a fixed assignment on the neutral profile (pairs with exhaustiveBestScore). */
export function beamBestScore(seed: string, position: Position, baseStats: SkillStats, heightRoll: number, verticalRoll: number, width = 40): number {
  const rolls = rollSeed(seed);
  const ctx = makeCtx(resolveProfile(position), rolls);
  const baseQ = SKILL_STAT_NAMES.map((s) => Math.round(baseStats[s] * 4));
  return beamSearch(ctx, baseQ, physOpt(heightRoll, verticalRoll), width)[0].score;
}

// ── Skill chip assignment ────────────────────────────────────────────────────

function physOpt(heightRoll: number, verticalRoll: number): PhysOpt {
  const p = makePhysicalAttributes(heightRoll, verticalRoll);
  return { heightRoll, verticalRoll, heightCm: p.heightCm, verticalCm: p.verticalCm };
}

/** Chips sorted high to low onto stats sorted by weight high to low. */
export function priorityAssignment(profile: ResolvedProfile, chips: number[]): number[] {
  const chipsQ = chips.map((c) => Math.round(c * 4)).sort((a, b) => b - a);
  const order = profile.w.map((w, i) => ({ w, i })).sort((a, b) => b.w - a.w || a.i - b.i);
  const out = Array(N_STATS).fill(0);
  order.forEach((o, rank) => (out[o.i] = chipsQ[rank]));
  return out;
}

function statTargets(ctx: Ctx): { stat: number; min: number }[][] {
  const targets: { stat: number; min: number }[][] = [];
  const expand = (prereqs: Prereq[]): { stat: number; min: number }[][] => {
    let acc: { stat: number; min: number }[][] = [[]];
    for (const p of prereqs) {
      if (p.kind === 'stat') acc = acc.map((t) => [...t, { stat: IDX[p.stat], min: p.min * 4 }]);
      else if (p.kind === 'or') {
        const alts = p.any.filter((s) => s.kind === 'stat') as Extract<Prereq, { kind: 'stat' }>[];
        if (alts.length) acc = acc.flatMap((t) => alts.map((s) => [...t, { stat: IDX[s.stat], min: s.min * 4 }]));
      }
    }
    return acc;
  };
  const sources = [...ctx.bitAbilities, ...MOVER_GROUPS.map((g) => ABILITY_MAP[g.abilityId])];
  for (const ability of sources) for (const t of expand(ability.prereqs)) if (t.length) targets.push(t);
  return targets;
}

function candidateAssignments(ctx: Ctx, phys: PhysOpt, limit: number): number[][] {
  const { profile, rolls, budget } = ctx;
  const standing = 1.3 * phys.heightCm;
  const spike = 1.3 * phys.heightCm + phys.verticalCm;
  const block = 1.3 * phys.heightCm + 0.85 * phys.verticalCm;
  const bumpBudget = Math.max(0, budget - 4);

  const proxy = (q: number[]): number => {
    const st: FastState = { q, standing, spike, block, year: rolls.year };
    const k0 = knapsack(ctx, eligibilityMask(ctx, st)).best[budget];
    const bumped = q.map((x, i) => (i === STA ? x : x + 1));
    const k1 = knapsack(ctx, eligibilityMask(ctx, { ...st, q: bumped })).best[bumpBudget];
    return linearScore(profile, q, phys.heightCm, spike, block) + 0.6 * k0 + 0.4 * Math.max(k0, k1);
  };

  const climb = (start: number[]): { q: number[]; score: number } => {
    const q = start.slice();
    let score = proxy(q);
    for (;;) {
      let bestGain = 1e-9;
      let bi = -1;
      let bj = -1;
      for (let i = 0; i < N_STATS; i++) {
        for (let j = i + 1; j < N_STATS; j++) {
          if (q[i] === q[j]) continue;
          [q[i], q[j]] = [q[j], q[i]];
          const gain = proxy(q) - score;
          [q[i], q[j]] = [q[j], q[i]];
          if (gain > bestGain) {
            bestGain = gain;
            bi = i;
            bj = j;
          }
        }
      }
      if (bi < 0) break;
      [q[bi], q[bj]] = [q[bj], q[bi]];
      score += bestGain;
    }
    return { q, score };
  };

  const sorted = priorityAssignment(profile, rolls.chips);
  const order = profile.w.map((w, i) => ({ w, i })).sort((a, b) => b.w - a.w || a.i - b.i).map((o) => o.i);
  const starts: number[][] = [sorted];
  for (const target of statTargets(ctx)) {
    const pool = sorted.slice().sort((a, b) => a - b);
    const q = Array(N_STATS).fill(-1);
    let ok = true;
    for (const req of [...target].sort((a, b) => b.min - a.min)) {
      if (q[req.stat] >= 0) continue;
      let at = pool.findIndex((c) => c >= req.min);
      if (at < 0) at = pool.findIndex((c) => c >= req.min - 1);
      if (at < 0) {
        ok = false;
        break;
      }
      q[req.stat] = pool.splice(at, 1)[0];
    }
    if (!ok) continue;
    pool.sort((a, b) => b - a);
    for (const i of order) if (q[i] < 0) q[i] = pool.shift()!;
    starts.push(q);
  }

  const found = new Map<string, { q: number[]; score: number }>();
  for (const start of starts) {
    const end = climb(start);
    found.set(end.q.join(), end);
  }
  // The strict priority assignment always competes, so the result can never be worse than "sort and assign".
  if (!found.has(sorted.join())) found.set(sorted.join(), { q: sorted, score: proxy(sorted) + 1e6 });
  else found.get(sorted.join())!.score += 1e6;
  return [...found.values()]
    .sort((a, b) => b.score - a.score || (a.q.join() < b.q.join() ? -1 : 1))
    .slice(0, limit)
    .map((f) => f.q);
}

// ── Character assembly + verification with the repo's functions ──────────────

const PREFERRED: Record<Position, PreferredPosition> = { S: 'S', WS: 'OH', OP: 'OPP', MB: 'MB', Li: 'Li' };

function baseCharacter(rolls: SeedRolls, phys: PhysOpt, baseQ: number[], position: Position, name: string): Character {
  const seed = rolls.seed;
  const a = seededPhysicalRoll(seed, 0);
  const b = seededPhysicalRoll(seed, 1);
  const skills = Object.fromEntries(SKILL_STAT_NAMES.map((s, i) => [s, baseQ[i] / 4])) as SkillStats;
  const exp = experienceFromRoll(rolls.experienceRoll);
  const character: Character = {
    name,
    schoolYear: rolls.year,
    graduated: false,
    physicalPool: { rollA: { dice: a.dice, total: a.total }, rollB: { dice: b.dice, total: b.total } },
    physical: makePhysicalAttributes(phys.heightRoll, phys.verticalRoll),
    reaches: null,
    skillPool: { rolls: Array.from({ length: 10 }, (_, i) => { const c = seededSkillChip(seed, i); return { dice: c.dice, value: c.value }; }) },
    skills,
    yearRoll: rolls.year,
    experience: exp,
    apBudget: { base: 10, yearBonus: rolls.yearBonus, experienceBonus: exp.bonus, levelUpGains: 0, total: rolls.apTotal, spent: 0, remaining: rolls.apTotal },
    selectedAbilities: [],
    levelUpHistory: [],
    weeklyMatches: [],
    profile: { traits: seededTraits(seed), bio: '', positions: { primary: PREFERRED[position], secondary: null, tertiary: null } },
    seed,
    seeded: true,
  };
  return character;
}

/** Recompute the stored (denormalised) reaches + AP budget the way the app does. */
export function finaliseCharacter(character: Character): Character {
  const out = { ...character };
  out.reaches = applyDerivedEffects(out);
  out.apBudget = computeAPBudget(out);
  return out;
}

/**
 * Replays the purchases in order through the repo's evaluateAbility (eligible +
 * affordable at the moment of purchase), then runs the repo's validation sweep
 * and AP maths on the finished character. Returns human-readable problems.
 */
export function verifyCharacter(character: Character): string[] {
  const problems: string[] = [];
  if (!character.skills || !character.physical) return ['character is incomplete'];
  let current: Character = { ...character, selectedAbilities: [] };
  for (const sel of character.selectedAbilities) {
    const ability = ABILITY_MAP[sel.abilityId];
    if (!ability) {
      problems.push(`unknown ability ${sel.abilityId}`);
      continue;
    }
    const tiered = !!ability.tiers?.length;
    if (tiered ? sel.tier < 1 || sel.tier > ability.tiers!.length : sel.tier !== 0) problems.push(`${ability.name}: bad tier ${sel.tier}`);
    const ev = evaluateAbility(ability, current, applyStatEffects(current, current.skills!), applyDerivedEffects(current), sel.tier);
    if (!ev.eligible) problems.push(`${ability.name}: not eligible when bought (${ev.prereqResults.filter((r) => !r.met).map((r) => r.label).join('; ') || 'maxed out'})`);
    if (!ev.affordable) problems.push(`${ability.name}: not affordable when bought`);
    current = { ...current, selectedAbilities: [...current.selectedAbilities, sel] };
  }
  for (const bad of findIneligibleAbilities(character)) problems.push(`${bad.name}: ineligible in final state (${bad.reason})`);
  if (apRemaining(character) < 0) problems.push(`AP debt: ${apRemaining(character)}`);
  const byAbility = new Map<string, SelectedAbility[]>();
  for (const sel of character.selectedAbilities) byAbility.set(sel.abilityId, [...(byAbility.get(sel.abilityId) ?? []), sel]);
  for (const [id, copies] of byAbility) {
    copies.forEach((inst, i) => {
      if (instanceNeedsChooser(ABILITY_MAP[id]?.effects, inst.chooserSelections, copies.slice(0, i))) problems.push(`${id}: unresolved chooser`);
    });
  }
  return problems;
}

export function toSimPlayer(character: Character, position: Position, id: string, name: string, number: number): SimPlayer {
  const eff = applyStatEffects(character, character.skills!);
  const reaches = applyDerivedEffects(character)!;
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const r1 = (v: number) => Math.round(v * 10) / 10;
  return {
    id,
    name,
    number,
    position,
    year: character.schoolYear,
    heightCm: r1(reaches.effectiveHeightCm),
    spikeReachCm: r1(reaches.spikingReachCm),
    blockReachCm: r1(reaches.blockingReachCm),
    stats: Object.fromEntries(SKILL_STAT_NAMES.map((s) => [s, r2(eff[s])])) as Record<SkillStat, number>,
    abilities: Object.fromEntries(abilityTiers(character)),
    ...simChoices(character),
  };
}

function simChoices(character: Character): { choices?: SimChoices } {
  const out: SimChoices = {};
  for (const sel of character.selectedAbilities) {
    const pick = sel.chooserSelections[0];
    if (sel.abilityId === 'momentum-player' && Array.isArray(pick) && pick.length === 2) out['momentum-player'] = [pick[0], pick[1]];
    if (sel.abilityId === 'flexibility' && typeof pick === 'string') (out.flexibility ??= []).push(pick);
  }
  return Object.keys(out).length ? { choices: out } : {};
}

function orderedSelections(ctx: Ctx, baseQ: number[], node: NodeEval, uidPrefix: string): SelectedAbility[] {
  const out: SelectedAbility[] = [];
  const push = (abilityId: string, tier: number, chooser: Record<number, SkillStat | string>) =>
    out.push({ uid: `${uidPrefix}-${out.length + 1}`, abilityId, tier, chooserSelections: { ...chooser } });
  for (const group of MOVER_GROUPS) {
    // Canonical order = STAT_MOVER_IDS order. Within a gated group, the copy that crosses the gate goes last.
    const acts = group.actions.filter((a) => node.counts[a] > 0);
    if (group.gate !== null) {
      const crosses = (a: number) => MOVER_ACTIONS[a].dq.some((d, i) => d > 0 && baseQ[i] + node.counts[a] * d >= group.gate!);
      acts.sort((x, y) => Number(crosses(x)) - Number(crosses(y)));
    }
    for (const a of acts) for (let n = 0; n < node.counts[a]; n++) push(group.abilityId, 0, MOVER_ACTIONS[a].chooser);
  }
  const { purchases } = knapsackPurchases(ctx, node.mask, ctx.budget - node.spent);
  for (const p of purchases) push(p.abilityId, p.tier, {});
  return out;
}

// ── Rationale ────────────────────────────────────────────────────────────────

function tierName(sel: SelectedAbility): string {
  const ability = ABILITY_MAP[sel.abilityId];
  const roman = ['', 'I', 'II', 'III', 'IV', 'V'];
  return ability.tiers?.length ? `${ability.name} ${roman[sel.tier] ?? sel.tier}` : ability.name;
}

function statReqs(prereqs: Prereq[]): { stat: number; min: number }[] {
  return prereqs.filter((p): p is Extract<Prereq, { kind: 'stat' }> => p.kind === 'stat').map((p) => ({ stat: IDX[p.stat], min: p.min * 4 }));
}

interface Winner {
  phys: PhysOpt;
  baseQ: number[];
  node: NodeEval;
  character: Character;
}

function buildRationale(ctx: Ctx, position: Position, win: Winner, alt: NodeEval | null, sortedQ: number[]): string[] {
  const lines: string[] = [];
  const { rolls } = ctx;
  const base = POSITION_PROFILES[position];
  const { phys, baseQ, node, character } = win;
  const bought = character.selectedAbilities;
  const nonMovers = bought.filter((s) => !MOVER_SET.has(s.abilityId));

  // Physical
  const mod = character.physical!.verticalModifier;
  const modText = mod === 0 ? 'no height modifier' : `${mod > 0 ? '+' : ''}${mod} height modifier`;
  const primary = base.reachWeights.block >= base.reachWeights.spike ? 'block' : 'spike';
  if (rolls.physical[0] === rolls.physical[1]) {
    lines.push(`Both physical rolls are ${rolls.physical[0]}: ${cm(phys.heightCm)} cm tall, ${cm(phys.verticalCm)} cm jump (${modText}).`);
  } else if (alt) {
    const mine = primary === 'block' ? node.blockReach : node.spikeReach;
    const theirs = primary === 'block' ? alt.blockReach : alt.spikeReach;
    const why =
      base.heightWeight > 0 && node.heightCm > alt.heightCm
        ? `a middle hits quicks and closes blocks on about half a jump, so height wins (${cm(node.heightCm)} cm tall vs ${cm(alt.heightCm)} cm the other way; full-jump block reach ${cm(node.blockReach)} cm vs ${cm(alt.blockReach)} cm)`
        : position === 'Li'
        ? `reach barely matters for a libero (${primary} reach ${cm(mine)} cm vs ${cm(theirs)} cm the other way)`
        : `${primary} reach ${cm(mine)} cm vs ${cm(theirs)} cm the other way` +
          (mine + 0.05 < theirs ? `, but the overall ${POSITION_NAME[position]} fit is better (${fmt(node.score)} vs ${fmt(alt.score)})` : '');
    lines.push(`Put the ${phys.heightRoll} roll on Height (${cm(phys.heightCm)} cm) and the ${phys.verticalRoll} on Vertical (${modText}, ${cm(phys.verticalCm)} cm jump): ${why}.`);
  }

  // Chips
  const order = ctx.profile.w.map((w, i) => ({ w, i })).sort((a, b) => b.w - a.w || a.i - b.i).map((o) => o.i);
  lines.push(`Best chips to the ${base.label} priorities: ${order.slice(0, 4).map((i) => `${SKILL_STAT_NAMES[i]} ${fmtQ(baseQ[i])}`).join(', ')}.`);
  const unlocksBy = (stat: number, lo: number, hi: number): string[] =>
    bought
      .filter((s) => statReqs(ABILITY_MAP[s.abilityId].prereqs).some((r) => r.stat === stat && r.min > lo && r.min <= hi))
      .map((s) => ABILITY_MAP[s.abilityId].name)
      .filter((n, i, arr) => arr.indexOf(n) === i);
  const moved: string[] = [];
  for (const i of order) {
    if (baseQ[i] <= sortedQ[i]) continue;
    const unlocked = unlocksBy(i, sortedQ[i] + (node.eff[i] - baseQ[i]), node.eff[i]);
    if (unlocked.length) lines.push(`Put the ${fmtQ(baseQ[i])} chip on ${SKILL_STAT_NAMES[i]} (strict priority order gives it ${fmtQ(sortedQ[i])}) to unlock ${unlocked.join(', ')}.`);
    else moved.push(`${SKILL_STAT_NAMES[i]} ${fmtQ(sortedQ[i])} -> ${fmtQ(baseQ[i])}`);
  }
  if (moved.length) lines.push(`Also shifted chips off strict priority order for a better overall fit: ${moved.join(', ')}.`);

  // Stat movers
  for (const group of MOVER_GROUPS) {
    const ability = ABILITY_MAP[group.abilityId];
    for (const a of group.actions) {
      const n = node.counts[a];
      if (!n) continue;
      const act = MOVER_ACTIONS[a];
      const times = n > 1 ? ` x${n}` : '';
      const ap = `${n * act.cost} AP`;
      const up = act.dq.findIndex((d, i) => d > 0 && i !== STA);
      if (group.abilityId === 'rest') {
        const unlocked = unlocksBy(STA, node.eff[STA] - n * act.dq[STA], node.eff[STA]);
        if (unlocked.length) lines.push(`Rest${times} (${ap}) lifts Stamina to ${fmtQ(node.eff[STA])} to unlock ${unlocked.join(', ')}.`);
        else if (node.eff[STA] > baseQ[STA]) lines.push(`Rest${times} (${ap}) for raw Stamina (${fmtQ(baseQ[STA])} -> ${fmtQ(node.eff[STA])}).`);
        else lines.push(`Rest${times} (${ap}) to hold Stamina at ${fmtQ(node.eff[STA])} after training costs (floor for a ${base.label}: ${fmt(base.staminaFloor)}).`);
      } else if (up >= 0) {
        const unlocked = unlocksBy(up, baseQ[up], node.eff[up]);
        const range = `${SKILL_STAT_NAMES[up]} ${fmtQ(baseQ[up])} -> ${fmtQ(node.eff[up])}`;
        lines.push(`${ability.name}${times} on ${SKILL_STAT_NAMES[up]} (${ap}; ${range})${unlocked.length ? ` to unlock ${unlocked.join(', ')}` : ` for raw ${SKILL_STAT_NAMES[up]}`}.`);
      } else if (act.vertCm) {
        lines.push(`${ability.name}${times} for +${n * act.vertCm} cm vertical (${ap}).`);
      } else if (act.heightCm) {
        lines.push(`${ability.name} (${ap}): +${act.heightCm} cm height, ${cm(1.3 * act.heightCm)} cm on both reaches.`);
      } else if (act.spikeCm) {
        lines.push(`${ability.name} (${ap}): +${act.spikeCm} cm spike reach.`);
      } else if (act.coef !== null) {
        lines.push(`${ability.name} (${ap}): block reach coefficient 0.85 -> ${act.coef} (+${cm((act.coef - 0.85) * node.verticalCm)} cm).`);
      }
    }
  }

  // Abilities
  if (nonMovers.length) {
    const spentOn = nonMovers.reduce((s, sel) => s + cumulativeCost(ABILITY_MAP[sel.abilityId], sel.tier), 0);
    lines.push(`Abilities (${spentOn} AP): ${nonMovers.map(tierName).join(', ')}.`);
  } else {
    lines.push('No position abilities are within reach of these stats.');
  }
  if (rolls.leftHanded && bought.some((s) => s.abilityId === 'left-handed')) lines.push('Naturally left-handed (from the seed), so Left Handed was available at creation.');
  if (node.eff[STA] !== baseQ[STA]) lines.push(`Stamina ends at ${fmtQ(node.eff[STA])} (chip ${fmtQ(baseQ[STA])}).`);
  const left = apRemaining(character);
  lines.push(left === 0 ? `All ${rolls.apTotal} AP spent.` : `${left} of ${rolls.apTotal} AP left unspent: nothing worthwhile costs ${left} AP or less.`);
  return lines;
}

// ── Public entry point ───────────────────────────────────────────────────────

export interface AutoBuildOptions {
  name?: string;
  id?: string;
  number?: number;
  archetype?: Archetype;
  /** 'fast' screens (narrow beam, 2 assignments); 'full' is the real build. */
  effort?: 'fast' | 'full';
  /** 0 disables the per-student ability taste jitter. Default 0.2. */
  styleJitter?: number;
  /** Override the search effort (experiments only). */
  tuning?: { width: number; candidates: number; refine?: boolean; refineWidth?: number; refineLoss?: number };
}

const EFFORT = { fast: { width: 8, candidates: 2 }, full: { width: 24, candidates: 4 } };
const SCREEN = { width: 8, candidates: 2 };
const REFINE_ROUNDS = 3;
const REFINE_WIDTH = 4;
/** Swaps that give up more than this many fit points of raw stat value are not worth a beam search. */
const REFINE_MAX_LINEAR_LOSS = 1.0;
/** Fit points: when the two physical assignments screen closer than this, both get the full search. */
const PHYS_SCREEN_MARGIN = 1.5;

export function autoBuild(seed: string, position: Position, options: AutoBuildOptions = {}): AutoBuildResult {
  const { archetype = 'balanced', effort = 'full', styleJitter = 0.2 } = options;
  const name = options.name ?? '';
  const rolls = rollSeed(seed);
  const profile = resolveProfile(position, archetype, styleJitter > 0 ? styleFactorFor(seed, styleJitter) : undefined);
  const ctx = makeCtx(profile, rolls);
  const { width, candidates } = options.tuning ?? EFFORT[effort];
  const refineSwaps = options.tuning ? options.tuning.refine !== false : effort === 'full';
  const sortedQ = priorityAssignment(profile, rolls.chips);

  const [ra, rb] = rolls.physical;
  const physOptions = ra === rb ? [physOpt(ra, rb)] : [physOpt(Math.max(ra, rb), Math.min(ra, rb)), physOpt(Math.min(ra, rb), Math.max(ra, rb))];

  type Found = { baseQ: number[]; node: NodeEval };
  const assignmentCache = new Map<PhysOpt, number[][]>();
  const search = (phys: PhysOpt, w: number, c: number): Found[] => {
    const found: Found[] = [];
    let ranked = assignmentCache.get(phys);
    if (!ranked) assignmentCache.set(phys, (ranked = candidateAssignments(ctx, phys, Math.max(candidates, SCREEN.candidates))));
    for (const baseQ of ranked.slice(0, c)) {
      for (const node of beamSearch(ctx, baseQ, phys, w)) found.push({ baseQ, node });
    }
    return found.sort((x, y) => y.node.score - x.node.score || x.node.spent - y.node.spent || (x.baseQ.join() < y.baseQ.join() ? -1 : 1));
  };
  const verified = (phys: PhysOpt, found: Found[]): Winner => {
    const failures: string[] = [];
    for (const f of found) {
      const shell = baseCharacter(rolls, phys, f.baseQ, position, name);
      shell.selectedAbilities = orderedSelections(ctx, f.baseQ, f.node, `${seed}:${position}`);
      const character = finaliseCharacter(shell);
      const problems = verifyCharacter(character);
      if (problems.length === 0) return { phys, baseQ: f.baseQ, node: f.node, character };
      failures.push(...problems);
    }
    throw new Error(`autoBuild(${seed}, ${position}): no candidate passed verification: ${failures.slice(0, 5).join(' | ')}`);
  };

  // Both Height/Vertical assignments get a cheap screening search; the full search runs on the
  // leader, and on the other one too only when the screening scores are close.
  // Full effort only: polish the leading chip assignment with real (narrow-beam) evaluations of
  // every single swap that does not cost too much raw stat value, repeated while it improves.
  const refine = (phys: PhysOpt, found: Found[]): Found[] => {
    if (!refineSwaps) return found;
    let best = found[0];
    const extra: Found[] = [];
    for (let round = 0; round < REFINE_ROUNDS; round++) {
      let improved: Found | null = null;
      const q = best.baseQ;
      for (let i = 0; i < N_STATS; i++) {
        for (let j = i + 1; j < N_STATS; j++) {
          if (q[i] === q[j]) continue;
          if (((profile.w[i] - profile.w[j]) * (q[i] - q[j])) / 4 > (options.tuning?.refineLoss ?? REFINE_MAX_LINEAR_LOSS)) continue;
          const swapped = q.slice();
          [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
          const node = beamSearch(ctx, swapped, phys, options.tuning?.refineWidth ?? REFINE_WIDTH, 1)[0];
          if (node.score > (improved ?? best).node.score + 1e-9) improved = { baseQ: swapped, node };
        }
      }
      if (!improved) break;
      const polished = beamSearch(ctx, improved.baseQ, phys, width).map((node) => ({ baseQ: improved!.baseQ, node }));
      extra.push(...polished);
      best = polished[0].node.score >= improved.node.score ? polished[0] : improved;
    }
    return [...extra, ...found].sort((x, y) => y.node.score - x.node.score || x.node.spent - y.node.spent || (x.baseQ.join() < y.baseQ.join() ? -1 : 1));
  };

  let win: Winner;
  let alt: NodeEval | null = null;
  if (physOptions.length === 1) {
    win = verified(physOptions[0], refine(physOptions[0], search(physOptions[0], width, candidates)));
  } else {
    const screen = physOptions.map((phys) => ({ phys, found: search(phys, SCREEN.width, SCREEN.candidates) })).sort((x, y) => y.found[0].node.score - x.found[0].node.score);
    const close = screen[0].found[0].node.score - screen[1].found[0].node.score < PHYS_SCREEN_MARGIN;
    const full = screen.map((s, i) => (i === 0 || close ? { phys: s.phys, found: search(s.phys, width, candidates) } : s)).sort((x, y) => y.found[0].node.score - x.found[0].node.score);
    win = verified(full[0].phys, refine(full[0].phys, full[0].found));
    alt = full[1].found[0].node;
  }

  const character = win.character;
  const fitBreakdown = fitOfCharacter(character, position, 'balanced');
  const objectiveCheck = fitOfCharacterOnProfile(character, profile);
  if (Math.abs(objectiveCheck - win.node.score) > 1e-6) {
    throw new Error(`autoBuild(${seed}, ${position}): search score ${win.node.score} != recomputed ${objectiveCheck}`);
  }
  const budget = computeAPBudget(character);
  return {
    seed,
    position,
    character,
    sim: toSimPlayer(character, position, options.id ?? seed, name, options.number ?? 0),
    rationale: buildRationale(ctx, position, win, alt, sortedQ),
    fit: Math.round(fitBreakdown.total * 1000) / 1000,
    fitBreakdown,
    rating: ratingFromFit(position, fitBreakdown.total),
    objective: Math.round(win.node.score * 1000) / 1000,
    apTotal: apIncomeTotal(character),
    apSpent: budget.spent,
    apRemaining: budget.remaining,
    problems: [],
  };
}

/** Same maths as fitOfCharacter but on an already resolved (possibly jittered) profile. */
function fitOfCharacterOnProfile(character: Character, profile: ResolvedProfile): number {
  const eff = applyStatEffects(character, character.skills!);
  const reaches = applyDerivedEffects(character)!;
  let total = 0;
  SKILL_STAT_NAMES.forEach((s, i) => (total += profile.w[i] * eff[s]));
  total += physicalFit(profile, reaches.effectiveHeightCm, reaches.spikingReachCm, reaches.blockingReachCm);
  total -= STAMINA_PENALTY_PER_POINT * Math.max(0, profile.staminaFloor - eff.Stamina);
  return total + abilityValue(profile, abilityTiers(character));
}
