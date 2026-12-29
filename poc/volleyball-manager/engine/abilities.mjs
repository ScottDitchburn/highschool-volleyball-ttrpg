// Every ability effect lives in this one table. The engine reads the numbers from here
// (via PARAMS.abilities), so re-balancing is a data edit. Unknown ability ids are ignored.
// Tiers are 1-based; a tier above maxTier is clamped.
// Every modifier is in d20 points and a multiple of 0.25. Arrays named ...ByTier hold the value
// at each tier (index 0 = not owned), so what the table says is exactly what lands on the check.
export const ABILITIES = {
  // --- serving -------------------------------------------------------------
  // faultLineByTier[tier] = serve fault when kept d20 + Serve is at or under this value.
  // powerStat = extra powerStat * (Power - 2.5) on the serve total, rounded to 0.25.
  // valueWeight = how much serve power counts when comparing servers (pinch-server choice).
  'jump-serve': {
    maxTier: 5,
    summary: 'Jump spin serve: biggest pressure, biggest fault band. Tiers add power and trim the fault band.',
    serve: { powerByTier: [0, 3.5, 3.5, 3.75, 4.25, 4.25], faultLineByTier: [0, 12.25, 12, 11.75, 11.25, 10.75], powerStat: 0.5, valueWeight: 0.3 },
  },
  'jump-float-serve': {
    maxTier: 5,
    summary: 'Jump float: moderate pressure and fault band. Tiers add movement and trim the fault band.',
    serve: { powerByTier: [0, 2, 2.25, 2.75, 3, 3.25], faultLineByTier: [0, 10, 9.5, 8.75, 8.25, 7.75], powerStat: 0, valueWeight: 0.3 },
  },

  // --- blocking ------------------------------------------------------------
  'read-block': { maxTier: 5, summary: 'Bonus to the Block Read check.', readByTier: [0, 0.5, 1.25, 2, 3.5, 5] },
  'guess-blocking': {
    maxTier: 1,
    summary: 'Gambles on where the set goes against any disguised set: a right guess is a big read bonus, a wrong one a smaller penalty; right more often than not.',
    hit: 6.5, miss: -3, rightChance: 0.6, useAtDeception: 2,
  },
  'double-jump': {
    maxTier: 3,
    summary: 'A middle who jumped with the quick can still reach the other ball: high balls (I), 2nd tempo (II), bic (III).',
    coversByTier: [[], ['high'], ['high', '2nd'], ['high', '2nd', 'bic']], maxBlockers: 3, arrivesLate: true,
  },
  // travelJump replaces height.helpJump for this blocker when he travels to join a block.
  'swing-block': {
    maxTier: 1,
    summary: 'Converts the run to the pin into height: blocking reach uses 0.9 of the vertical, and most of the jump survives the travel. Slower to read quicks.',
    verticalShare: 0.9, baseVerticalShare: 0.85, travelJump: 0.85, quickRead: -1,
  },

  // --- attacking routes ----------------------------------------------------
  'route-running-mb': {
    maxTier: 4,
    summary: 'Unlocks middle routes: B/31 (1), C/back quick (2), slide (3), minus-tempo (4). Small attack bonus on quicks.',
    routes: { B: 1, C: 2, slide: 3, minus: 4 },
    attackByTier: [0, 0.25, 0.25, 0.5, 0.5], minusSetterSet: 3.5,
  },
  'route-running-ws': {
    maxTier: 4,
    // chooseByTier is a setter choice weight on this hitter's 2nd-tempo routes, not a modifier on a check.
    summary: 'Unlocks wing fast routes: go / fast right (1), cut-in (3). Early tiers are live as decoys but rarely called; attack bonus on 2nd-tempo routes grows by tier.',
    routes: { go: 1, 'fast-right': 1, 'cut-in': 3 },
    attackByTier: [0, 0, 0.25, 0.25, 1], chooseByTier: [0, -4, -2.5, -1, 0],
  },
  'backrow-attack': {
    maxTier: 2,
    summary: 'Unlocks pipe and D ball (1) and bic (2). Tier 1 hits at a back-row penalty, tier 2 at none.',
    routes: { pipe: 1, D: 1, bic: 2 },
    attackByTier: [0, -0.75, 0],
  },

  // --- setting -------------------------------------------------------------
  'setting-form': { maxTier: 3, summary: 'Deception bonus on the Disguise check.', deceptionByTier: [0, 0.5, 1, 1.5] },
  'athletic-setting': {
    maxTier: 5,
    summary: 'Chance to treat the pass as one tier better for route availability (or to reach a far poor pass).',
    upgradeBase: 0.05, upgradePerTier: 0.08,
  },
  'emergency-setting': {
    maxTier: 4,
    summary: 'Preferred emergency setter; bonus to the emergency set check. At IV the emergency set runs the medium-pass (!) options instead of one high ball.',
    setByTier: [0, 0.75, 1.5, 2.25, 4], gradeByTier: [1, 1, 1, 1, 2],
  },
  playcalling: {
    maxTier: 3,
    summary: 'Combination plays when two or more fast routes by different attackers are live.',
    combos: [null, { name: 'X (cross)', bonus: 1.5 }, { name: 'tandem', bonus: 2.5 }, { name: 'time-lag', bonus: 3.5 }],
    goodPassFactor: 0.5,
  },
  // chooseByTier is a setter choice weight (how readily the dump is called), not a modifier on a check.
  'setter-dumps': { maxTier: 5, summary: 'Unlocks the setter dump on a perfect/good pass when front row.', attackByTier: [0, 0.5, 1, 2, 3, 4], chooseByTier: [0, 2, 2.5, 3, 3.25, 3.5] },

  // --- hitting -------------------------------------------------------------
  'tooling-the-block': {
    maxTier: 5,
    summary: 'Tool shot: removes the untrained penalty, adds to the attack and widens the block-out band downward.',
    attackByTier: [0, 0.25, 0.25, 0.5, 0.5, 0.75], bandByTier: [0, 0.25, 0.75, 1, 1.5, 1.75],
  },
  'hitting-angles': { maxTier: 4, summary: 'Angle/cut shot: removes the extra error risk and adds to the attack.', attackByTier: [0, 0.25, 0.75, 1, 1.5] },
  'block-breaker': { maxTier: 5, summary: 'Power shot bonus against an incomplete block (late or not well formed).', attackByTier: [0, 0.5, 1, 2, 3, 4] },
  'out-of-system-hitting': { maxTier: 4, summary: 'Bonus on poor sets and poor (-) passes.', attackByTier: [0, 0.5, 0.75, 1.25, 1.5] },

  // --- defence -------------------------------------------------------------
  hustle: { maxTier: 4, summary: 'Dig and cover bonus.', digByTier: [0, 0.25, 0.5, 0.75, 1], coverByTier: [0, 0.25, 0.5, 0.75, 1] },
  'block-follow': { maxTier: 4, summary: 'Covers the hitter: bonus to the cover check after a stuff block.', coverByTier: [0, 0.75, 1.5, 2.25, 3] },
  'form-reading': { maxTier: 1, summary: 'Dig bonus against power and angle shots.', dig: 0.75 },
  'overhand-pass': { maxTier: 1, summary: 'Receive bonus against float and jump-float serves.', receiveVsFloat: 1 },

  // --- mental --------------------------------------------------------------
  'mental-fortitude': { maxTier: 5, summary: 'Personal bonus in clutch situations (late close sets, long rallies).', clutchByTier: [0, 0.25, 0.5, 0.75, 1, 1.25] },
  // The largest value that applies is used; the three do not stack. The run channel applies while the
  // opponent has won runLength or more points in a row in this set.
  'captain-reliability': {
    maxTier: 5,
    summary: 'Team-wide bonus while on court: long rallies (from I), the opponent on a scoring run (from II), late close sets (from III).',
    longRallyByTier: [0, 0.25, 0.5, 0.5, 0.75, 0.75], lateByTier: [0, 0, 0, 0.25, 0.25, 0.5],
    runByTier: [0, 0, 0.25, 0.25, 0.5, 0.5], runLength: 3,
  },

  // --- physical ------------------------------------------------------------
  'left-handed': {
    maxTier: 1,
    summary: 'Bonus hitting from the right side and on dumps, small penalty from the left; the spin costs the receiver on float and jump-float serves.',
    rightSide: 0.25, leftSide: -0.25, dump: 0.5, serveSpin: 0.25, serveSpinOn: ['float', 'jump-float'],
  },
  // Choices per player arrive on SimPlayer.choices (see README); each entry here has a default.
  // flexibility tier = number of options owned (1 or 2); options are picked from choices.flexibility.
  flexibility: {
    maxTier: 2,
    summary: 'Spin: the opponent passing or digging his serves and spikes takes a penalty. Midair rotation: bonus on his spike against two or more blockers.',
    options: ['spin', 'midair-rotation'], defaultOptions: ['spin', 'midair-rotation'],
    spin: -0.5, rotation: 0.5, rotationMinBlockers: 2, rotationReachShare: 1,
  },
  // A blocker who would arrive late (always on a double jump; on a quick when he is the late last blocker)
  // stays on the floor instead: no late penalty, standing reach (1.3 x height). standingClose is a block-check
  // modifier on those touches (0 = none).
  'standing-block': {
    maxTier: 1,
    summary: 'Never late on a double jump or a commit to a quick: blocks at standing reach instead of jump reach on those touches.',
    needsDoubleJump: 3, standingClose: -1.25,
  },

  // --- presence ------------------------------------------------------------
  // deltaByFace[face] is added to both chosen stats for the whole match (index 0 unused).
  'momentum-player': {
    maxTier: 1,
    summary: 'Rolls 1d4 at the start of each match: on 3 or 4 both chosen stats gain +0.5, on 1 both lose 0.75.',
    die: 4, deltaByFace: [0, -0.75, 0, 0.5, 0.5],
    defaultStats: { S: ['Set', 'IQ'], WS: ['Spike', 'Pass'], OP: ['Spike', 'Power'], MB: ['Block', 'Spike'], Li: ['Dig', 'Pass'] },
  },
  antagonize: {
    maxTier: 1,
    summary: 'One opponent with lower IQ takes a penalty on one stat, on touches made directly against the antagonizer.',
    penalty: -0.75, defaultStat: 'Spike',
  },
  // tier = number of copies (one partner each); both players must own it and name each other.
  'teammate-chemistry': {
    maxTier: 6,
    summary: 'Bonus on a touch that directly follows the named partner\'s touch (pass or dig to set, set to attack).',
    bonus: 0.25,
  },
  // tierOf[situation] = the tier from which opponents take the penalty in that situation (cumulative).
  // serve: receiving his serve; read: the opposing read check while he is front row; soleBlock: hitting
  // into his block when he is the only blocker; spike: the lead blocker's block check and the dig check on
  // his attack; block: hitting into any block he is in.
  aura: {
    maxTier: 4,
    summary: 'Opponents take a penalty: receiving his serve and reading while he is front row (I), hitting into his single block (II), blocking or digging his spike (III), hitting into any block he is in (IV).',
    penalty: -0.25, tierOf: { serve: 1, read: 1, soleBlock: 2, spike: 3, block: 4 },
  },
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
