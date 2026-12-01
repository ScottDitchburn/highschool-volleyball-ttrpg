// Every ability effect lives in this one table. The engine reads the numbers from here
// (via PARAMS.abilities), so re-balancing is a data edit. Unknown ability ids are ignored.
// Tiers are 1-based; a tier above maxTier is clamped.
export const ABILITIES = {
  // --- serving -------------------------------------------------------------
  // power = flat bonus to the serve total; perTier adds per tier.
  // faultByTier[tier] = serve fault when the KEPT die is <= this value.
  // powerStat = extra K * powerStat * (Power - 2.5) on the serve total.
  'jump-serve': {
    maxTier: 5,
    summary: 'Jump spin serve: biggest pressure, biggest fault band. Tiers add power and trim the fault band.',
    serve: { power: 1.7, perTier: 0.15, faultByTier: [0, 6, 6, 5, 5, 5], powerStat: 0.5 },
  },
  'jump-float-serve': {
    maxTier: 5,
    summary: 'Jump float: moderate pressure and fault band. Tiers add movement and trim the fault band.',
    serve: { power: 0.7, perTier: 0.2, faultByTier: [0, 4, 4, 4, 3, 3], powerStat: 0 },
  },

  // --- blocking ------------------------------------------------------------
  'read-block': { maxTier: 5, summary: 'Bonus to the Block Read check.', readPerTier: 0.3 },
  'guess-blocking': {
    maxTier: 1,
    summary: 'Gamble on the read (coin flip hit/miss), only used when the offence deception is high.',
    hit: 3, miss: -3, useAtDeception: 3,
  },
  'double-jump': {
    maxTier: 3,
    summary: 'A middle beaten by the read can jump again: tier-scaled chance to add himself as a late blocker.',
    lateChancePerTier: 0.15,
  },
  'swing-block': { maxTier: 1, summary: 'Bonus to the block check when part of a multi-blocker block.', multiBlockBonus: 0.5 },

  // --- attacking routes ----------------------------------------------------
  'route-running-mb': {
    maxTier: 4,
    summary: 'Unlocks middle routes: B/31 (1), C/back quick (2), slide (3), minus-tempo (4). Small attack bonus per tier on quicks.',
    routes: { B: 1, C: 2, slide: 3, minus: 4 },
    attackPerTier: 0.1, minusSetterSet: 3.5,
  },
  'route-running-ws': {
    maxTier: 4,
    summary: 'Unlocks wing fast routes: go / fast right (1), cut-in (3). Small attack bonus per tier on 2nd-tempo routes.',
    routes: { go: 1, 'fast-right': 1, 'cut-in': 3 },
    attackPerTier: 0.1,
  },
  'backrow-attack': {
    maxTier: 2,
    summary: 'Unlocks pipe and D ball (1) and bic (2). Tier 1 hits at a back-row penalty, tier 2 at none.',
    routes: { pipe: 1, D: 1, bic: 2 },
    attackByTier: [0, -0.5, 0],
  },

  // --- setting -------------------------------------------------------------
  'setting-form': { maxTier: 3, summary: 'Deception bonus on the Disguise check.', deceptionPerTier: 0.3 },
  'athletic-setting': {
    maxTier: 5,
    summary: 'Chance to treat the pass as one tier better for route availability (or to reach a far poor pass).',
    upgradeBase: 0.1, upgradePerTier: 0.12,
  },
  'emergency-setting': {
    maxTier: 4,
    summary: 'Preferred emergency setter; bonus to the emergency set check.',
    setPerTier: 0.5,
  },
  playcalling: {
    maxTier: 3,
    summary: 'Combination plays when two or more fast routes by different attackers are live.',
    combos: [null, { name: 'X (cross)', bonus: 1.0 }, { name: 'tandem', bonus: 1.5 }, { name: 'time-lag', bonus: 2.0 }],
    goodPassFactor: 0.5,
  },
  'setter-dumps': { maxTier: 5, summary: 'Unlocks the setter dump on a perfect/good pass when front row.', attackPerTier: 0.3 },

  // --- hitting -------------------------------------------------------------
  'tooling-the-block': {
    maxTier: 5,
    summary: 'Tool shot: removes the untrained penalty, adds to the attack and widens the block-out band downward.',
    attackPerTier: 0.1, bandPerTier: 0.2,
  },
  'hitting-angles': { maxTier: 4, summary: 'Angle/cut shot: removes the extra error risk and adds to the attack.', attackPerTier: 0.2 },
  'block-breaker': { maxTier: 5, summary: 'Power shot bonus against any block.', attackPerTier: 0.2 },
  'out-of-system-hitting': { maxTier: 4, summary: 'Bonus on poor sets and poor (-) passes.', perTier: 0.25 },

  // --- defence -------------------------------------------------------------
  hustle: { maxTier: 4, summary: 'Dig and cover bonus.', digPerTier: 0.2, coverPerTier: 0.15 },
  'block-follow': { maxTier: 4, summary: 'Covers the hitter: bonus to the cover check after a stuff block.', coverPerTier: 0.5 },
  'form-reading': { maxTier: 1, summary: 'Dig bonus against power and angle shots.', dig: 0.5 },
  'overhand-pass': { maxTier: 1, summary: 'Receive bonus against float and jump-float serves.', receiveVsFloat: 0.6 },

  // --- mental --------------------------------------------------------------
  'mental-fortitude': { maxTier: 5, summary: 'Personal bonus in clutch situations (late close sets, long rallies).', clutchPerTier: 0.1 },
  'captain-reliability': { maxTier: 5, summary: 'Team-wide bonus in clutch situations while on court.', teamClutchPerTier: 0.05 },

  // --- physical ------------------------------------------------------------
  'left-handed': { maxTier: 1, summary: 'Bonus hitting from the right side and on dumps; small penalty from the left.', rightSide: 0.4, leftSide: -0.25, dump: 0.5 },
};

export function cleanAbilities(raw, table = ABILITIES) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of Object.keys(raw)) {
    const def = table[id];
    if (!def) continue;
    const t = Math.floor(Number(raw[id]));
    if (!(t >= 1)) continue;
    out[id] = Math.min(t, def.maxTier);
  }
  return out;
}
