import { ABILITIES } from './abilities.mjs';

// Every tunable of the engine. simulateMatch(..., { params }) deep-merges overrides onto this.
// Base rule: keep the higher of 2d20, add the stat, add modifiers. Everything here is in real
// d20 points. Band thresholds are margins of an opposed check (acting total - opposing total);
// a band applies when margin >= its threshold, checked from the top down.
export const PARAMS = {
  dice: { sides: 20 },

  match: {
    setPoints: 25,
    decidingSetPointsBo3: 25, // Japanese high-school best-of-3 plays the third set to 25
    decidingSetPointsBo5: 15,
    winBy: 2,
    subsPerSet: 6,
    timeoutsPerSet: 2,
    maxNetCrossings: 60,
  },

  // Fault lines: a serve faults when kept d20 + Serve is at or under the line (risk.fault and
  // targetFault move it).
  serve: {
    float: { power: 0, faultLine: 7 },
    risk: { safe: { power: -1, fault: -1.5 }, normal: { power: 0, fault: 0 }, aggressive: { power: 1.25, fault: 1.5 } },
    timeoutIce: -1.5,
    otherReceiverChance: 0.15, // share of serves that find someone outside the 3 primary passers
    accuracy: { base: 0.5, perServe: 0.15, min: 0.2, max: 0.9 },
    targetFault: { weakest: 0, ace: 0, zone: 0 }, // extra fault line by serve target
    seamPenalty: -1, // serveTarget 'ace': receiver penalty when the seam is found
  },

  // margin = serve total - pass total
  receive: { ace: 13.5, shank: 11.25, overTight: 11, over: 9.5, poorFar: 7.5, poor: 5.5, medium: 1.75, good: -3 },

  set: {
    baseDC: 7,
    gradeDC: { 4: 0, 3: 1.5, 2: 4, 1: 4 },
    routeDC: { 'high-outside': 0, 'high-right': 1, D: 1.5, go: 1.5, 'fast-right': 2.5, 'cut-in': 2.5, pipe: 1.5, bic: 3.5, A: 2.5, B: 3.5, C: 3.5, slide: 3.5, minus: 5 },
    quickOnGoodPass: 2.5, // extra DC for 1st-tempo routes off a '+' pass
    tempoTactic: { fast: 1, balanced: 0, high: -1 },
    tempoTacticByGrade: {}, // extra set DC keyed by tactic then pass grade
    perfectAt: 10.5,
    okAt: 0,
    errorFace: 2, // ball-handling error when the kept die is at or under this face
    emergencyErrorFace: 3,
    emergencyPenalty: 0,
    upgradeGradePenalty: 1,
  },

  setAI: {
    spikeWeight: 1.8,
    tempoValue: { 0: 1.2, 1: 1.6, 2: 1.4, 3: 0 },
    backRow: -0.8,
    dump: -3.0,
    temp: 1.6,
    tactic: { fast: { fast: 0.8, high: 0 }, balanced: { fast: 0, high: 0 }, high: { fast: 0, high: 0.8 } },
    fatigueWeight: 0.6, // how much a tired hitter's fatigue penalty counts against being chosen
  },

  deception: {
    enabled: true,
    options: { 1: -4, 2: -1, 3: 2.5, 4: 5, 5: 6.5 }, // by distinct attackers threatening
    varietyPerRoute: 0.75,
    varietyCap: 2,
    tempo: { 0: 5, 1: 3.5, 2: 1.5, 3: 0 },
    poorSet: -3.5,
    perfectSet: 1,
    tactic: { fast: 0, balanced: 0, high: 0 }, // disguise shift from the team's tempo tactic
    tacticByGrade: {}, // same, keyed by tactic then pass grade (4 = perfect .. 1 = poor)
  },

  read: {
    // blockers = number of thresholds the read margin (read - disguise) reaches
    bands: { 0: [-17.5, -1, 99], 1: [-18.5, -6.5, 99], 2: [-20, -8, 6], 3: [-99, -10, 5.5] },
    lateBand: 5, // margin within this of the last threshold reached -> the last blocker is late
    wellFormedAt: 6.5, // margin this far past the last threshold reached -> well-formed block
    scheme: {
      read: {},
      commit: { hit: 7.5, miss: -3.5 },
      stack: { hit: 3.5, miss: -3.5 },
    },
  },

  attack: {
    setQuality: { poor: -4, ok: 0, perfect: 2 },
    // hitting error when kept d20 + Spike is at or under the line for the set quality
    errorLine: { poor: 8, ok: 11.5, perfect: 8.5 },
    overpassErrorLine: 6.5,
    poorPass: 0,
    reachPer10cm: 0.4,
    reachMin: -1.25,
    reachMax: 1.75,
    overpass: 3.5,
    firstContact: -0.5,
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
    readPer10cm: 1.25, // read-check bonus per 10 cm of the middle's height over wallRefCm (half on 2nd tempo)
    closePer10cm: 0, // block bonus per 10 cm of the middle's height when they join a pin block
    closeHighBall: 0.5, // share of closePer10cm that applies on a high ball (everyone has time to jump)
    wallPer10cm: 1.25,
    wallRefCm: 178,
    wallMax: 3.5,
  },

  // Rock-paper-scissors plans (inactive unless a team sets the plan fields in its tactics).
  // offencePlan quick|wide|combo vs blockPlan commit|spread|bunch: commit beats quick, spread beats wide,
  // bunch beats combo; quick beats spread, wide beats bunch, combo beats commit. Applied to the read
  // check on attacks of the planned type. servePlan power|short|target vs receivePlan deep|forward|shield:
  // deep beats power, forward beats short, shield beats target; power beats shield, short beats deep,
  // target beats forward. Applied to the receive check.
  plans: {
    enabled: true, // false = the old serveRisk / serveTarget / blockScheme / tempo dials
    offenceBias: 1.5, // set-choice weight toward the planned attack type (not a dice modifier)
    offenceBase: { quick: 0, wide: 1.5, combo: 1 },
    block: { quick: 10, wide: 3.75, combo: 7.5 }, // read swing by planned attack type: + when the block plan beats it, - when it loses
    serveBase: { power: 0, short: 0, target: 0 },
    receive: { hit: 0.75, miss: -0.75 },
    // Shield is a two-passer receive: the weakest passer is taken out of the pattern, the other two
    // pass at -penalty; targetHit is any extra bonus it still gets against target serving.
    shield: { penalty: 0.25, targetHit: 0 },
    // Computer-run teams (SimTeam.ai true) only. vary false = they play their house plans all match.
    // Otherwise each plan is drawn at the start of every set: the house plan with weight houseWeight,
    // each alternative with altWeight. After losing a set, each plan is instead, with probability
    // reactChance, the counter to the plan the opponent ran in that set.
    ai: { vary: true, houseWeight: 0.6, altWeight: 0.2, reactChance: 0.5 },
  },

  // errorLine: shift of the hitting-error line for that shot.
  shots: {
    power: { heat: 0, weight: 1.0 },
    angle: { vsBlock: 1.5, heat: -1.5, errorLine: 1.5, weight: 0.45 },
    tool: { untrained: -0.75, heat: -2.5, weight: 0.25, weightMulti: 0.5 },
    tip: { heat: -8.5, errorLine: -5, weight: 0.06, weightPoorSet: 0.6, weightTriple: 0.25 },
    dump: { heat: -2.5, errorLine: -4 },
    abilityWeight: 0.3,
  },

  block: {
    base: -1,
    blockers: { 1: -0.5, 2: 1, 3: 4 }, // bonus by number of blockers (lead blocker = best Block among them)
    tempo: { 0: -5.5, 1: -4, 2: -1.5, 3: 0 },
    late: -2.5,
    wellFormed: 1.5,
    // margin = attack total - block total
    stuffAt: -6, // <= stuff
    softAt: -3, // <= soft touch
    cleanAt: 5, // >= clean past; between softAt and cleanAt = deflection / tool zone
    softHeat: -6,
    deflectHeat: -1.5,
  },

  // Counter-attacks off a dig or a block cover are swung from a scramble: less pace for the
  // defence to handle (heat) and a more controlled swing (errorLine shift).
  transition: { heat: -2.25, errorLine: -2.5 },

  cover: { dc: 22.5, perfectAt: 6.5 },

  dig: {
    base: 0,
    openNet: 3,
    tempoHeat: { 0: 3, 1: 2, 2: 2.5, 3: 0 }, // faster sets give the defence less time
    channel: { 1: -0.25, 2: 2, 3: 3.25 }, // dig bonus by number of blockers: the block funnels the hit
    powerWeight: 0.5, // heat gets powerWeight * (Power - 2.5),
    speedWeight: 0.25, // dig gets speedWeight * (Speed - 2.5),
    rallyHeatFrom: 10,
    rallyHeatPer: 1.75,
    // margin = heat - dig total
    bands: { kill: -0.5, over: -1.25, poorFar: -3.5, poor: -5.5, medium: -13, good: -14.5 },
    weights: { Li: 1.6, WS: 1.0, OP: 0.9, MB: 0.8, S: 0.5, frontOff: 0.35, frontOffTip: 1.2 },
  },

  fatigue: {
    load: { float: 0.2, jumpServe: 0.6, receive: 0.3, set: 0.25, attack: 1.0, block: 0.7, dig: 0.5 },
    capPerStamina: 11,
    loadStep: 7,
    penStep: 0.25,
    maxPen: 1.5,
    recovery: 0.5, // load multiplier between sets
    subAt: -0.5,
    subStatPerPen: 1.2, // a like-for-like sub comes on when better than the starter's main stat less this x the penalty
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
