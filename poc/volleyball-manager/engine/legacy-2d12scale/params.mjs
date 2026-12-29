import { ABILITIES } from './abilities.mjs';

// Every tunable of the engine. simulateMatch(..., { params }) deep-merges overrides onto this.
// Band thresholds are margins of an opposed check (acting total - opposing total); a band
// applies when margin >= its threshold, checked from the top down.
// Base rule: keep-highest 2d20 + 1 x stat. Bands below are written on the keep-highest 2d12
// scale they were tuned on; the engine maps the d20 roll onto that scale, so a full stat point
// on d20 is K = sd(kh2d12) / sd(kh2d20) here.
const khSd = N => { const m = ((N + 1) * (4 * N - 1)) / (6 * N); return Math.sqrt(((N + 1) * (3 * N * N + N - 1)) / (6 * N) - m * m); };
export const BASE_SIDES = 20;

export const PARAMS = {
  K: khSd(12) / khSd(BASE_SIDES),
  // Thresholds were tuned at K0. When K differs, every band is shifted by (K - K0) * ref[...]
  // (the typical stat gap between the two sides of that check) so base rates stay centred.
  K0: 0.5,
  ref: { serveVsPass: -0.55, setStat: 3.35, readVsDisguise: -0.35, attackVsBlock: 0.35, attackVsDig: 0.2, coverStat: 2.9 },

  // model: 'kh2d12' | '1d12' | '2d12sum'. With rescale=true the alternative models are
  // linearly mapped to the mean/SD of keep-highest 2d12, which is equivalent to rescaling K
  // and every threshold by the SD ratio (isolates distribution SHAPE).
  dice: { model: 'kh2dN', sides: BASE_SIDES, rescale: true },
  // Serve fault / hitting error test. 'die': kept face <= line. 'skill': kept face + stat <= line + offset.
  // 'score': kept face + stat + modifiers (in d20 points) <= line + offset.
  errors: { mode: 'skill', offset: { serve: 3.2, attack: 3.7 } },

  match: {
    setPoints: 25,
    decidingSetPointsBo3: 25, // Japanese high-school best-of-3 plays the third set to 25
    decidingSetPointsBo5: 15,
    winBy: 2,
    subsPerSet: 6,
    timeoutsPerSet: 2,
    maxNetCrossings: 60,
  },

  serve: {
    float: { power: 0, fault: 2 },
    risk: { safe: { power: -0.6, fault: -1 }, normal: { power: 0, fault: 0 }, aggressive: { power: 0.75, fault: 1 } },
    timeoutIce: -1.0,
    otherReceiverChance: 0.15, // share of serves that find someone outside the 3 primary passers
    accuracy: { base: 0.5, perServe: 0.15, min: 0.2, max: 0.9 },
    targetFault: { weakest: 0, ace: 0, zone: 0 }, // extra fault line by serve target
    seamPenalty: -0.7, // serveTarget 'ace': receiver penalty when the seam is found
  },

  // margin = serve total - pass total
  receive: { ace: 8.0, shank: 6.85, overTight: 6.75, over: 5.85, poorFar: 4.5, poor: 3.1, medium: 0.95, good: -2.1 },

  set: {
    baseDC: 4.1,
    gradeDC: { 4: 0, 3: 1, 2: 2.5, 1: 2.5 },
    routeDC: { 'high-outside': 0, 'high-right': 0.5, D: 1, go: 1, 'fast-right': 1.5, 'cut-in': 1.5, pipe: 1, bic: 2, A: 1.5, B: 2, C: 2, slide: 2, minus: 3 },
    quickOnGoodPass: 1.5, // extra DC for 1st-tempo routes off a '+' pass
    tempoTactic: { fast: 0.5, balanced: 0, high: -0.5 },
    tempoTacticByGrade: {}, // extra set DC keyed by tactic then pass grade
    perfectAt: 6,
    okAt: 0,
    errorKept: 1,
    emergencyErrorKept: 2,
    emergencyPenalty: 0,
    upgradeGradePenalty: 0.5,
  },

  setAI: {
    spikeWeight: 1.8,
    tempoValue: { 0: 1.2, 1: 0.4, 2: 0.8, 3: 0 },
    backRow: -0.8,
    dump: -3.0,
    temp: 1.6,
    tactic: { fast: { fast: 0.8, high: 0 }, balanced: { fast: 0, high: 0 }, high: { fast: 0, high: 0.8 } },
  },

  deception: {
    enabled: true,
    options: { 1: -2.5, 2: -0.5, 3: 1.5, 4: 3, 5: 4 }, // by distinct attackers threatening
    varietyPerRoute: 0.4,
    varietyCap: 1.2,
    tempo: { 0: 3, 1: 2, 2: 1, 3: 0 },
    poorSet: -2,
    perfectSet: 0.5,
    tactic: { fast: 0, balanced: 0, high: 0 }, // disguise shift from the team's tempo tactic
    tacticByGrade: {}, // same, keyed by tactic then pass grade (4 = perfect .. 1 = poor)
  },

  read: {
    // blockers = number of thresholds the read margin (read - disguise) reaches
    bands: { 0: [-10.6, -0.6, 99], 1: [-11.1, -1.6, 99], 2: [-12.1, -4.1, 4.9], 3: [-99, -5.4, 4.9] },
    lateBand: 3, // margin within this of the last threshold reached -> the last blocker is late
    wellFormedAt: 4, // margin this far past the last threshold reached -> well-formed block
    scheme: {
      read: {},
      commit: { hit: 4.5, miss: -2.0 },
      stack: { hit: 2.0, miss: -2.0 },
    },
  },

  attack: {
    setQuality: { poor: -2, ok: 0, perfect: 1.0 },
    errorKept: { poor: 5, ok: 4, perfect: 3 },
    poorPass: -0.25,
    reachPer10cm: 0.25,
    reachMin: -0.75,
    reachMax: 1,
    overpass: 2,
    firstContact: -0.25,
  },

  // Height vs tempo ("full quick package"; all-1 fractions and zero bonuses switch it off). blockJump / attackJump: share of the jump
  // available by set tempo; quickReachScale multiplies the reach modifier and its clamp on
  // 0/1st tempo; wallPer10cm is a flat block bonus per 10 cm of lead-blocker height over wallRefCm.
  height: {
    blockJump: { 0: 0.3, 1: 0.45, 2: 0.8, 3: 1 },
    attackJump: { 0: 0.35, 1: 0.5, 2: 1, 3: 1 },
    refVerticalCm: 75,
    quickReachScale: 2,
    helpJump: 0.5, // extra jump share kept by a blocker who had to travel to the ball
    readPer10cm: 0.75, // read-check bonus per 10 cm of the middle's height over wallRefCm (half on 2nd tempo)
    closePer10cm: 0, // block bonus per 10 cm of the middle's height when they join a pin block
    closeHighBall: 0.5, // share of closePer10cm that applies on a high ball (everyone has time to jump)
    wallPer10cm: 0.75,
    wallRefCm: 178,
    wallMax: 2,
  },

  // Rock-paper-scissors plans (inactive unless a team sets the plan fields in its tactics).
  // offencePlan quick|wide|combo vs blockPlan commit|spread|bunch: commit beats quick, spread beats wide,
  // bunch beats combo; quick beats spread, wide beats bunch, combo beats commit. Applied to the read
  // check on attacks of the planned type. servePlan power|short|target vs receivePlan deep|forward|shield:
  // deep beats power, forward beats short, shield beats target; power beats shield, short beats deep,
  // target beats forward. Applied to the receive check.
  plans: {
    enabled: true, // false = the old serveRisk / serveTarget / blockScheme / tempo dials
    offenceBias: 1.5,
    offenceBase: { quick: 0, wide: 1, combo: 0.5 },
    block: { quick: 6, wide: 2.25, combo: 4.5 }, // read swing by planned attack type: + when the block plan beats it, - when it loses
    serveBase: { power: 0, short: 0, target: 0 },
    receive: { hit: 0.4, miss: -0.4 },
    // Shield is a two-passer receive: the weakest passer is taken out of the pattern, the other two
    // pass at -penalty; targetHit is any extra bonus it still gets against target serving.
    shield: { penalty: 0.2, targetHit: 0 },
  },

  shots: {
    power: { heat: 0, weight: 1.0 },
    angle: { vsBlock: 1.0, heat: -1.0, errorKept: 1, weight: 0.45 },
    tool: { untrained: -0.5, heat: -1.5, weight: 0.25, weightMulti: 0.5 },
    tip: { heat: -5, errorKept: -3, weight: 0.06, weightPoorSet: 0.6, weightTriple: 0.25 },
    dump: { heat: -1.5, errorKept: -2 },
    abilityWeight: 0.3,
  },

  block: {
    base: -0.6,
    blockers: { 1: 0.2, 2: 0.3, 3: 1.9 }, // bonus by number of blockers (lead blocker = best Block among them)
    tempo: { 0: -3.2, 1: -2.5, 2: -1, 3: 0 },
    late: -1.5,
    wellFormed: 1.0,
    // margin = attack total - block total
    stuffAt: -3.35, // <= stuff
    softAt: -1.2, // <= soft touch
    cleanAt: 1.6, // >= clean past; between softAt and cleanAt = deflection / tool zone
    softHeat: -3.5,
    deflectHeat: -1.0,
  },

  cover: { dc: 13.75, perfectAt: 4 },

  dig: {
    base: 0,
    openNet: 1.4,
    tempoHeat: { 0: 1.8, 1: 1.2, 2: 1.3, 3: 0 }, // faster sets give the defence less time
    channelPerBlocker: 0.45,
    powerWeight: 0.5, // heat gets K * powerWeight * (Power - 2.5),
    speedWeight: 0.3, // dig gets K * speedWeight * (Speed - 2.5),
    rallyHeatFrom: 10,
    rallyHeatPer: 0.5,
    // margin = heat - dig total
    bands: { kill: -0.25, over: -0.6, poorFar: -2.2, poor: -3.6, medium: -6.0, good: -8.5 },
    weights: { Li: 1.6, WS: 1.0, OP: 0.9, MB: 0.8, S: 0.5, frontOff: 0.35, frontOffTip: 1.2 },
  },

  fatigue: {
    load: { float: 0.2, jumpServe: 0.6, receive: 0.3, set: 0.25, attack: 1.0, block: 0.7, dig: 0.5 },
    capPerStamina: 11,
    loadStep: 7,
    penStep: 0.2,
    maxPen: 0.8,
    recovery: 0.5, // load multiplier between sets
    subAt: -0.4,
  },

  clutch: { scoreFromEnd: 5, longRally: 5 },

  subs: { pinchFromEnd: 5, pinchMaxDiff: 3, pinchMinGain: 0.5 },
  timeout: { run: 3 },

  abilities: ABILITIES,
};

function isObj(x) {
  return x && typeof x === 'object' && !Array.isArray(x);
}

export function deepMerge(base, over) {
  if (!isObj(over)) return over === undefined ? base : over;
  const out = isObj(base) ? { ...base } : {};
  for (const k of Object.keys(over)) out[k] = isObj(over[k]) ? deepMerge(out[k], over[k]) : over[k];
  return out;
}

export function withParams(overrides) {
  return overrides ? deepMerge(PARAMS, overrides) : PARAMS;
}
