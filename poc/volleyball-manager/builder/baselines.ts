// Baseline builders for the quality report. Both use only the repo's own
// rule functions, so every baseline character is legal.

import type { Ability, Character, SelectedAbility, SkillStat, SkillStats } from '../../../src/types';
import { SKILL_STAT_NAMES, makePhysicalAttributes, experienceFromRoll } from '../../../src/types';
import { ABILITIES, ABILITY_MAP } from '../../../src/data/abilities';
import { applyStatEffects, applyDerivedEffects } from '../../../src/engine/effects';
import { cumulativeCost, evaluateAbility, findIneligibleAbilities } from '../../../src/engine/prereqEngine';
import { apRemaining } from '../../../src/engine/apEngine';
import { seededDiceFaces, seededPhysicalRoll, seededSkillChip, seededTraits } from '../../../src/rng/seeded';
import { finaliseCharacter, priorityAssignment, rollSeed } from './autoBuild';
import { FLAVOUR_IDS, physicalFit, resolveProfile } from './profiles';
import type { Position } from './types';

function makeRng(seed: string, key: string): () => number {
  const stream = seededDiceFaces(seed, `vm-baseline-${key}`, 4000, 1_000_000);
  let i = 0;
  return () => (stream[i++ % stream.length] - 1) / 1_000_000;
}

function shell(seed: string, heightRoll: number, verticalRoll: number, skills: SkillStats): Character {
  const rolls = rollSeed(seed);
  const a = seededPhysicalRoll(seed, 0);
  const b = seededPhysicalRoll(seed, 1);
  const exp = experienceFromRoll(rolls.experienceRoll);
  return {
    name: '',
    schoolYear: rolls.year,
    graduated: false,
    physicalPool: { rollA: { dice: a.dice, total: a.total }, rollB: { dice: b.dice, total: b.total } },
    physical: makePhysicalAttributes(heightRoll, verticalRoll),
    reaches: null,
    skillPool: { rolls: Array.from({ length: 10 }, (_, i) => { const c = seededSkillChip(seed, i); return { dice: c.dice, value: c.value }; }) },
    skills,
    yearRoll: rolls.year,
    experience: exp,
    apBudget: { base: 10, yearBonus: rolls.yearBonus, experienceBonus: exp.bonus, levelUpGains: 0, total: rolls.apTotal, spent: 0, remaining: rolls.apTotal },
    selectedAbilities: [],
    levelUpHistory: [],
    weeklyMatches: [],
    profile: { traits: seededTraits(seed), bio: '', positions: { primary: null, secondary: null, tertiary: null } },
    seed,
    seeded: true,
  };
}

function randomChooser(ability: Ability, owned: SelectedAbility[], rand: () => number): Record<number, SkillStat | SkillStat[] | string> | null {
  const out: Record<number, SkillStat | SkillStat[] | string> = {};
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
  for (const [index, effect] of (ability.effects ?? []).entries()) {
    if (effect.kind === 'optionChoice') {
      const taken = new Set(owned.filter((s) => s.abilityId === ability.id).map((s) => s.chooserSelections[index]));
      const free = effect.options.filter((o) => !(effect.distinctPerPurchase && taken.has(o.id)));
      if (!free.length) return null;
      out[index] = pick(free).id;
    } else if (effect.kind === 'statDelta' && effect.choose) {
      if (effect.choose === 'twoSkills') {
        const first = pick(SKILL_STAT_NAMES);
        out[index] = [first, pick(SKILL_STAT_NAMES.filter((s) => s !== first))];
      } else {
        out[index] = pick(effect.choose === 'any' ? SKILL_STAT_NAMES : effect.choose);
      }
    }
  }
  return out;
}

/** Buy random legal purchases (new ability, or one more tier of an owned one) until nothing is affordable. */
function buyAtRandom(start: Character, pool: Ability[], rand: () => number, uidPrefix: string): Character {
  let character = start;
  for (let guard = 0; guard < 200; guard++) {
    const remaining = apRemaining(character);
    const eff = applyStatEffects(character, character.skills!);
    const derived = applyDerivedEffects(character);
    type Move = { next: SelectedAbility[] };
    const moves: (() => Move | null)[] = [];
    for (const ability of pool) {
      const firstTier = ability.tiers?.length ? 1 : 0;
      const ev = evaluateAbility(ability, character, eff, derived, firstTier);
      if (ev.eligible && ev.affordable) {
        moves.push(() => {
          const chooser = randomChooser(ability, character.selectedAbilities, rand);
          if (!chooser) return null;
          const sel: SelectedAbility = { uid: `${uidPrefix}-${character.selectedAbilities.length + 1}`, abilityId: ability.id, tier: firstTier, chooserSelections: chooser };
          return { next: [...character.selectedAbilities, sel] };
        });
      }
      const ownedSel = character.selectedAbilities.find((s) => s.abilityId === ability.id);
      if (ownedSel && ability.tiers && ownedSel.tier < ability.tiers.length) {
        const add = cumulativeCost(ability, ownedSel.tier + 1) - cumulativeCost(ability, ownedSel.tier);
        if (add <= remaining) {
          moves.push(() => ({ next: character.selectedAbilities.map((s) => (s === ownedSel ? { ...s, tier: s.tier + 1 } : s)) }));
        }
      }
    }
    let applied = false;
    while (moves.length && !applied) {
      const at = Math.floor(rand() * moves.length);
      const move = moves.splice(at, 1)[0]();
      if (!move) continue;
      const candidate = { ...character, selectedAbilities: move.next };
      // A purchase may not break something already owned (e.g. a Stamina cost dropping below a prereq).
      if (findIneligibleAbilities(candidate).length === 0 && apRemaining(candidate) >= 0) {
        character = candidate;
        applied = true;
      }
    }
    if (!applied) break;
  }
  return finaliseCharacter(character);
}

const FLAVOUR = new Set<string>(FLAVOUR_IDS);

/** Naive: bigger roll to Height, chips sorted onto the position's priorities, then random non-flavour purchases. */
export function naiveBuild(seed: string, position: Position): Character {
  const rolls = rollSeed(seed);
  const q = priorityAssignment(resolveProfile(position), rolls.chips);
  const skills = Object.fromEntries(SKILL_STAT_NAMES.map((s, i) => [s, q[i] / 4])) as SkillStats;
  const [a, b] = rolls.physical;
  const start = shell(seed, Math.max(a, b), Math.min(a, b), skills);
  return buyAtRandom(start, ABILITIES.filter((x) => !FLAVOUR.has(x.id)), makeRng(seed, `naive-${position}`), `${seed}:naive`);
}

/** Random legal: random physical assignment, random chip permutation, random purchases from all 45 abilities. */
export function randomBuild(seed: string, position: Position): Character {
  const rolls = rollSeed(seed);
  const rand = makeRng(seed, `random-${position}`);
  const chips = [...rolls.chips];
  for (let i = chips.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [chips[i], chips[j]] = [chips[j], chips[i]];
  }
  const skills = Object.fromEntries(SKILL_STAT_NAMES.map((s, i) => [s, chips[i]])) as SkillStats;
  const [a, b] = rand() < 0.5 ? rolls.physical : [rolls.physical[1], rolls.physical[0]];
  return buyAtRandom(shell(seed, a, b, skills), ABILITIES, rand, `${seed}:random`);
}

/**
 * Greedy: chips sorted onto the priorities, the physical assignment with the better reach score,
 * then repeatedly the position-table purchase (new ability or next tier) with the best value per AP.
 * No stat movers, no look-ahead — isolates what the search adds over a sensible hand heuristic.
 */
export function greedyBuild(seed: string, position: Position): Character {
  const rolls = rollSeed(seed);
  const profile = resolveProfile(position);
  const q = priorityAssignment(profile, rolls.chips);
  const skills = Object.fromEntries(SKILL_STAT_NAMES.map((s, i) => [s, q[i] / 4])) as SkillStats;
  const [a, b] = rolls.physical;
  const reachScore = (c: Character) => {
    const r = applyDerivedEffects(c)!;
    return physicalFit(profile, r.effectiveHeightCm, r.spikingReachCm, r.blockingReachCm);
  };
  const options = [shell(seed, a, b, skills), shell(seed, b, a, skills)];
  let character = reachScore(options[0]) >= reachScore(options[1]) ? options[0] : options[1];
  const serves = ['jump-serve', 'jump-float-serve'];
  for (let guard = 0; guard < 100; guard++) {
    const remaining = apRemaining(character);
    const eff = applyStatEffects(character, character.skills!);
    const derived = applyDerivedEffects(character);
    let best: { next: SelectedAbility[]; ratio: number } | null = null;
    for (const [id, values] of Object.entries(profile.abilityValues)) {
      const ability = ABILITY_MAP[id];
      if (id === 'left-handed' && !rolls.leftHanded) continue;
      const owned = character.selectedAbilities.find((s) => s.abilityId === id);
      if (!owned) {
        if (serves.includes(id) && character.selectedAbilities.some((s) => serves.includes(s.abilityId))) continue;
        const tier = ability.tiers?.length ? 1 : 0;
        const ev = evaluateAbility(ability, character, eff, derived, tier);
        if (!ev.eligible || !ev.affordable) continue;
        const ratio = values[0] / ev.tierCost;
        const sel: SelectedAbility = { uid: `${seed}:greedy-${character.selectedAbilities.length + 1}`, abilityId: id, tier, chooserSelections: {} };
        if (!best || ratio > best.ratio) best = { next: [...character.selectedAbilities, sel], ratio };
      } else if (ability.tiers && owned.tier < Math.min(ability.tiers.length, values.length)) {
        const add = cumulativeCost(ability, owned.tier + 1) - cumulativeCost(ability, owned.tier);
        if (add > remaining) continue;
        const ratio = values[owned.tier] / Math.max(add, 0.5);
        if (!best || ratio > best.ratio) best = { next: character.selectedAbilities.map((s) => (s === owned ? { ...s, tier: s.tier + 1 } : s)), ratio };
      }
    }
    if (!best) break;
    character = { ...character, selectedAbilities: best.next };
  }
  return finaliseCharacter(character);
}
