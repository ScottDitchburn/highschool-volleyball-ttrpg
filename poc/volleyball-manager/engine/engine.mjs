// Dice-based volleyball match simulation engine (proof of concept). Zero dependencies.
import { makeRng } from './rng.mjs';
import { PARAMS, withParams } from './params.mjs';
import { cleanAbilities } from './abilities.mjs';

export const ENGINE_VERSION = '0.1.0';

// Six-tier DataVolley-style quality scale used for receptions and digs.
export const GRADE = {
  4: { sym: '#', name: 'perfect' },
  3: { sym: '+', name: 'good' },
  2: { sym: '!', name: 'medium' },
  1: { sym: '-', name: 'poor' },
  0: { sym: '/', name: 'overpass' },
  [-1]: { sym: '=', name: 'error' },
};
const SYMS = ['#', '+', '!', '-', '/', '='];
const FRONT = [1, 2, 3];
const BACK = [0, 4, 5];
const SERVE_LABEL = { float: 'standing float', 'jump-float': 'jump float', jump: 'jump serve' };
const SERVE_VERB = { float: 'floats', 'jump-float': 'jump-floats', jump: 'jump-serves' };

const r2 = x => Math.round(x * 100) / 100;
const sg = v => (v >= 0 ? '+' : '') + r2(v);
// Every modifier lands on the 0.25 grid; computed ones (reach, height, Power) are rounded here.
const q4 = x => Math.round(x * 4) / 4;
const M = (mods, label, value) => {
  const v = q4(value);
  if (v) mods.push({ label, value: v });
};
const tv = (pr, AB, id, key) => AB[id][key][pr.ab[id] | 0] || 0;
const rollText = r => (r.dice.length ? `${r.kept}+${r.statValue}${r.mods.map(m => sg(m.value)).join('')} = ${r.total}` : `${r.stat} ${r.total}`);
const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
// Rock-paper-scissors plans. Offence plan vs block plan, serve plan vs receive formation.
const attackClass = o => (o.route === 'dump' || o.route === 'overpass' ? null : o.back || o.route === 'cut-in' ? 'combo' : o.tempo <= 1 && o.pr.pos === 'MB' ? 'quick' : 'wide');
const BLOCK_BEATS = { commit: 'quick', spread: 'wide', bunch: 'combo' }, BLOCK_LOSES = { commit: 'combo', spread: 'quick', bunch: 'wide' };
// Defaults are a neutral pairing on both sides (wide vs commit, target vs deep).
const PLAN_OPTIONS = { offencePlan: ['wide', 'quick', 'combo'], blockPlan: ['commit', 'spread', 'bunch'], servePlan: ['target', 'power', 'short'], receivePlan: ['deep', 'forward', 'shield'] };
const LEGACY_TACTICS = { serveRisk: 'normal', blockScheme: 'read', serveTarget: 'weakest', tempo: 'balanced' };
const planTactics = t => ({ ...LEGACY_TACTICS, ...Object.fromEntries(Object.entries(PLAN_OPTIONS).map(([k, opts]) => [k, opts.includes(t?.[k]) ? t[k] : opts[0]])) });
const RECV_BEATS = { deep: 'power', forward: 'short', shield: 'target' }, RECV_LOSES = { deep: 'short', forward: 'target', shield: 'power' };
const inverse = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k]));
// For each own plan: the opponent plan it answers, and the own plan that counters each opponent plan.
const COUNTER = {
  offencePlan: { vs: 'blockPlan', pick: BLOCK_LOSES },
  blockPlan: { vs: 'offencePlan', pick: inverse(BLOCK_BEATS) },
  servePlan: { vs: 'receivePlan', pick: RECV_LOSES },
  receivePlan: { vs: 'servePlan', pick: inverse(RECV_BEATS) },
};
const PLAN_WORD = { offencePlan: 'offence', blockPlan: 'block', servePlan: 'serve', receivePlan: 'receive' };

function newLine() {
  return { serves: 0, aces: 0, serveErrors: 0, rec: { '#': 0, '+': 0, '!': 0, '-': 0, '/': 0, '=': 0 }, sets: 0, assists: 0, setErrors: 0,
    att: 0, kills: 0, attErrors: 0, blocked: 0, stuffs: 0, blockTouches: 0, digs: 0, points: 0 };
}
const ak = () => ({ att: 0, kills: 0, err: 0, blocked: 0 });
function newTeamBox() {
  const by = keys => Object.fromEntries(keys.map(k => [k, ak()]));
  return {
    points: 0, pointsOnServe: 0, pointsByReason: {},
    serves: 0, aces: 0, serveErrors: 0, rec: { '#': 0, '+': 0, '!': 0, '-': 0, '/': 0, '=': 0 },
    serveByType: { float: { n: 0, err: 0, ace: 0, bp: 0 }, 'jump-float': { n: 0, err: 0, ace: 0, bp: 0 }, jump: { n: 0, err: 0, ace: 0, bp: 0 } },
    soOpp: 0, so: 0, fbOpp: 0, fbKill: 0, fbsoIncl: 0,
    soByGrade: Object.fromEntries(SYMS.map(s => [s, { n: 0, won: 0 }])),
    sets: 0, assists: 0, setErrors: 0, setQuality: { poor: 0, ok: 0, perfect: 0 }, emergencySets: 0, freeballs: 0,
    att: 0, kills: 0, attErrors: 0, blocked: 0, continues: 0,
    stuffs: 0, blockTouches: 0, digs: 0, covers: 0,
    killByGrade: by(['#', '+', '!', '-', 'direct']),
    killByBlockers: by([0, 1, 2, 3]),
    killByTempo: by([1, 2, 3]),
    soKillByTempo: by([1, 2, 3]),
    killByPos: by(['WS', 'OP', 'MB', 'S', 'Li']),
    quickAtt: ak(), pinAtt: ak(),
    blockersBy: { 'quick#': [0, 0, 0, 0], fastPin: [0, 0, 0, 0], pipe: [0, 0, 0, 0], 'pin!': [0, 0, 0, 0], 'high-': [0, 0, 0, 0] },
    quickLive: 0, quickSet: 0, held: 0, heldOpp: 0,
    optionsN: 0, optionsSum: 0, routesSum: 0, optionsByGrade: Object.fromEntries(['#', '+', '!', '-'].map(s => [s, { n: 0, sum: 0 }])),
    shots: { power: 0, angle: 0, tool: 0, tip: 0, dump: 0 },
    subs: 0, timeouts: 0,
  };
}

export function simulateMatch(teamA, teamB, opts = {}) {
  const P = opts.params ? withParams(opts.params) : PARAMS;
  return new Sim(teamA, teamB, String(opts.seed ?? 'seed'), opts.bestOf ?? 3, P, opts.log !== false).run();
}

class Sim {
  constructor(a, b, seed, bestOf, P, log) {
    this.P = P;
    this.AB = P.abilities;
    this.log = log;
    this.seed = seed;
    this.bestOf = bestOf;
    this.rng = makeRng(seed);
    this.defs = [a, b];
    this.teams = [this.mkTeam(a, 0), this.mkTeam(b, 1)];
    this.mbox = { rallies: 0, netCrossings: 0, contacts: 0, attacks: 0, ralliesNoAttack: 0, ralliesEndFirstAttack: 0, rallies2plus: 0, rallies4plus: 0, longestRally: 0, sets25: 0, loserScoreSum: 0, deuceSets: 0 };
    this.score = [0, 0];
    this.setTarget = 25;
    this.rs = null;
  }

  mkTeam(def, idx) {
    const players = new Map();
    for (const p of def.players) {
      const stats = {};
      for (const s of ['Spike', 'Serve', 'Pass', 'Dig', 'Set', 'Block', 'Speed', 'Power', 'IQ', 'Stamina']) stats[s] = Number.isFinite(p.stats?.[s]) ? p.stats[s] : 2.5;
      players.set(p.id, { p, id: p.id, pos: p.position, s: stats, team: idx, load: 0, ab: cleanAbilities(p.abilities, this.AB), box: newLine(), label: `#${p.number} ${p.name}` });
    }
    const lu = def.lineup || {};
    const baseRot = (lu.rotation || []).slice(0, 6);
    if (baseRot.length !== 6 || baseRot.some(id => !players.has(id)) || new Set(baseRot).size !== 6) throw new Error(`Team ${def.name}: lineup.rotation must list 6 distinct player ids`);
    const libero = lu.libero && players.has(lu.libero) && !baseRot.includes(lu.libero) ? players.get(lu.libero) : null;
    const benchIds = (lu.bench && lu.bench.length ? lu.bench : def.players.map(p => p.id)).filter(id => players.has(id) && !baseRot.includes(id) && (!libero || id !== libero.id));
    return {
      idx, def, name: def.name, players, baseRot, libero, benchIds,
      tactics: this.P.plans.enabled ? planTactics(def.tactics) : { ...LEGACY_TACTICS, ...(def.tactics || {}) },
      ai: def.ai === true,
      rot: [], court: [], liberoOut: null, subsUsed: 0, timeouts: 0, pinch: null, spent: new Set(), iced: false,
      box: newTeamBox(),
    };
  }

  // ---------------------------------------------------------------- dice
  // Keep the higher of two dice.
  roll() {
    const N = this.P.dice.sides;
    const a = 1 + Math.floor(this.rng() * N), b = 1 + Math.floor(this.rng() * N);
    return { dice: [a, b], kept: a > b ? a : b };
  }

  // Serve faults and hitting errors: kept die + stat at or under the line. Setter handling
  // errors (withStat false): the kept die alone at or under the face.
  lowRoll(roll, line, withStat) {
    return roll.kept + (withStat ? roll.statValue : 0) <= line;
  }

  fatigue(pr) {
    const F = this.P.fatigue;
    const cap = F.capPerStamina * pr.s.Stamina;
    if (pr.load <= cap) return 0;
    return -Math.min(F.maxPen, F.penStep * Math.ceil((pr.load - cap) / F.loadStep));
  }

  check(pr, stat, statValue, mods) {
    const d = this.roll();
    const f = this.fatigue(pr);
    M(mods, 'fatigue', f);
    if (this.clutch) M(mods, 'clutch', tv(pr, this.AB, 'mental-fortitude', 'clutchByTier'));
    const cap = this.teams[pr.team].cap;
    if (cap) {
      const C = this.AB['captain-reliability'];
      const run = this.conceded[pr.team] >= C.runLength ? C.runByTier[cap] : 0;
      M(mods, 'captain', Math.max(this.longRally ? C.longRallyByTier[cap] : 0, this.late ? C.lateByTier[cap] : 0, run));
    }
    let total = d.kept + statValue;
    for (const m of mods) total += m.value;
    return { dice: d.dice, kept: d.kept, stat, statValue: r2(statValue), mods, total: r2(total) };
  }

  dc(label, total, mods) {
    return { dice: [], kept: 0, stat: label, statValue: 0, mods, total: r2(total) };
  }

  pick(items, weights) {
    let sum = 0;
    for (const w of weights) sum += w;
    let x = this.rng() * sum;
    for (let i = 0; i < items.length; i++) {
      x -= weights[i];
      if (x < 0) return items[i];
    }
    return items[items.length - 1];
  }

  ev(e) {
    if (this.log) this.rs.events.push(e);
  }

  // ---------------------------------------------------------------- match / set structure
  run() {
    const P = this.P;
    const need = Math.ceil(this.bestOf / 2);
    const setsWon = [0, 0];
    const sets = [];
    this.firstServe = this.rng() < 0.5 ? 0 : 1;
    this.matchPre = this.matchStart();
    let n = 0;
    while (setsWon[0] < need && setsWon[1] < need) {
      n++;
      const deciding = n === this.bestOf && this.bestOf > 1;
      const target = deciding ? (this.bestOf >= 5 ? P.match.decidingSetPointsBo5 : P.match.decidingSetPointsBo3) : P.match.setPoints;
      const set = this.playSet(n, target, deciding);
      setsWon[set.winner]++;
      sets.push(set);
      for (const t of this.teams) for (const pr of t.players.values()) pr.load *= P.fatigue.recovery;
    }
    return {
      meta: { seed: this.seed, engineVersion: ENGINE_VERSION, bestOf: this.bestOf, dice: `kh2d${P.dice.sides}` },
      teams: this.defs.map(d => ({ id: d.id, name: d.name, tactics: d.tactics, lineup: d.lineup, players: d.players })),
      sets,
      result: { setsWon, winner: setsWon[0] > setsWon[1] ? 0 : 1 },
      box: this.finalize(sets),
    };
  }

  // Per-match choices: the Momentum Player roll, Flexibility options, chemistry pairs and Antagonize
  // targets. Only owners touch the RNG, so a match without these abilities is unchanged.
  matchStart() {
    const AB = this.AB, pre = [];
    const ev = e => { if (this.log) pre.push({ roll: null, vs: null, margin: null, ...e }); };
    const MP = AB['momentum-player'], F = AB.flexibility, An = AB.antagonize;
    const isStat = (pr, s) => typeof s === 'string' && s in pr.s;
    for (const t of this.teams) for (const pr of t.players.values()) {
      const ch = pr.p.choices || {};
      if (pr.ab['momentum-player']) {
        const pick = ch['momentum-player'];
        const stats = Array.isArray(pick) && pick.length === 2 && pick[0] !== pick[1] && pick.every(s => isStat(pr, s)) ? pick.slice() : MP.defaultStats[pr.pos] || MP.defaultStats.WS;
        const face = 1 + Math.floor(this.rng() * MP.die);
        const delta = MP.deltaByFace[face] || 0;
        for (const s of stats) pr.s[s] += delta;
        ev({ type: 'momentum', team: t.idx, player: pr.id, die: MP.die, face, stats, delta, outcome: delta > 0 ? 'up' : delta < 0 ? 'down' : 'even',
          text: `${pr.label} rolls ${face} on 1d${MP.die} for Momentum Player: ${delta ? `${stats.join(' and ')} ${sg(delta)} for the match` : 'no change'}.` });
      }
      if (pr.ab.flexibility) {
        const pick = Array.isArray(ch.flexibility) ? [...new Set(ch.flexibility.filter(o => F.options.includes(o)))] : [];
        pr.flex = new Set((pick.length ? pick : F.defaultOptions).slice(0, pr.ab.flexibility));
      }
    }
    for (const t of this.teams) {
      const named = pr => (pr.ab['teammate-chemistry'] && Array.isArray(pr.p.choices?.['teammate-chemistry']) ? pr.p.choices['teammate-chemistry'].slice(0, pr.ab['teammate-chemistry']) : []);
      for (const pr of t.players.values()) {
        const partners = named(pr).map(id => t.players.get(id)).filter(q => q && q !== pr && named(q).includes(pr.id));
        if (partners.length) pr.chem = new Set(partners);
      }
    }
    for (const t of this.teams) for (const pr of t.players.values()) {
      if (!pr.ab.antagonize) continue;
      const O = this.teams[1 - t.idx], pick = pr.p.choices?.antagonize || {};
      const stat = isStat(pr, pick.stat) ? pick.stat : An.defaultStat;
      let target = null;
      if (pick.target && O.players.has(pick.target)) {
        const x = O.players.get(pick.target);
        if (x.s.IQ < pr.s.IQ) target = x;
      } else {
        const bySpike = list => list.filter(x => x.pos !== 'Li').sort((a, b) => b.s.Spike - a.s.Spike);
        const all = [...O.players.values()];
        target = [...bySpike(all.filter(x => O.baseRot.includes(x.id))), ...bySpike(all.filter(x => !O.baseRot.includes(x.id)))].find(x => x.s.IQ < pr.s.IQ) || null;
      }
      if (!target) continue;
      pr.antag = { target, stat };
      ev({ type: 'antagonize', team: t.idx, player: pr.id, target: target.id, stat, outcome: 'antagonize',
        text: `${pr.label} antagonizes ${target.label} (${O.name}): ${stat} ${sg(An.penalty)} on touches against him.` });
    }
    return pre;
  }

  // Penalty on victim's check on stat when the touch is made directly against src and src antagonizes him.
  antag(victim, src, stat) {
    return src && src.antag && src.antag.target === victim && src.antag.stat === stat ? this.AB.antagonize.penalty : 0;
  }

  aura(pr, situation) {
    const t = pr.ab.aura | 0, need = this.AB.aura.tierOf[situation];
    return t > 0 && need > 0 && t >= need;
  }

  // Computer-run plan choice at the start of a set. Only varying teams touch the RNG, so a match
  // without them is unchanged. Returns one 'plans' event per team whose plans changed.
  planSet(n) {
    const P = this.P, A = P.plans.ai, out = [];
    if (!P.plans.enabled || !A.vary) return out;
    const prev = this.teams.map(t => ({ ...t.tactics }));
    for (const t of this.teams) {
      if (!t.ai) continue;
      const house = planTactics(t.def.tactics), opp = prev[1 - t.idx];
      const lost = this.lastSetWinner != null && this.lastSetWinner !== t.idx;
      const changes = [];
      for (const k of Object.keys(PLAN_OPTIONS)) {
        let to, why = 'mix';
        if (lost && this.rng() < A.reactChance) {
          to = COUNTER[k].pick[opp[COUNTER[k].vs]];
          why = 'counter';
        } else {
          const opts = PLAN_OPTIONS[k];
          to = this.pick(opts, opts.map(o => (o === house[k] ? A.houseWeight : A.altWeight)));
        }
        if (to !== prev[t.idx][k]) changes.push({ plan: k, from: prev[t.idx][k], to, reason: why, ...(why === 'counter' ? { answers: opp[COUNTER[k].vs] } : {}) });
        t.tactics[k] = to;
      }
      if (changes.length && this.log) out.push({ type: 'plans', team: t.idx, player: null, roll: null, vs: null, margin: null, outcome: 'plans', set: n,
        plans: Object.fromEntries(Object.keys(PLAN_OPTIONS).map(k => [k, t.tactics[k]])), changes,
        text: `${t.name} game plan for set ${n}: ${changes.map(c => `${PLAN_WORD[c.plan]} ${c.from} -> ${c.to}${c.reason === 'counter' ? ` (answers their ${c.answers})` : ''}`).join('; ')}.` });
    }
    return out;
  }

  playSet(n, target, deciding) {
    const P = this.P;
    const planEvents = this.planSet(n);
    const sc = [0, 0];
    this.score = sc;
    this.setTarget = target;
    for (const t of this.teams) {
      t.rot = t.baseRot.map(id => t.players.get(id));
      t.liberoOut = null;
      t.subsUsed = 0;
      t.timeouts = P.match.timeoutsPerSet;
      t.pinch = null;
      t.spent = new Set();
      t.iced = false;
    }
    let serving = deciding ? (this.rng() < 0.5 ? 0 : 1) : (this.firstServe + n - 1) % 2;
    let run = 0;
    this.conceded = [0, 0];
    let pre = [...(n === 1 ? this.matchPre : []), ...planEvents];
    const rallies = [];
    for (;;) {
      this.preRally(serving, run, pre);
      const scoreBefore = [sc[0], sc[1]];
      const court = this.log ? this.teams.map(t => t.court.map(pr => pr.id)) : null;
      const res = this.playRally(serving, pre);
      sc[res.winner]++;
      this.conceded[res.winner] = 0;
      this.conceded[1 - res.winner]++;
      this.account(res, serving);
      if (this.log) {
        rallies.push({ n: rallies.length + 1, scoreBefore, servingTeam: serving, court, events: res.rs.events, winner: res.winner, reason: res.reason,
          netCrossings: res.rs.crossings, contacts: res.rs.contacts, attacks: res.rs.attacks, scoreAfter: [sc[0], sc[1]] });
      }
      pre = [];
      if (res.winner === serving) run++;
      else {
        const W = this.teams[res.winner];
        W.rot.push(W.rot.shift());
        serving = res.winner;
        run = 0;
        if (this.log) pre.push({ type: 'rotation', team: W.idx, player: W.rot[0].id, rotation: W.rot.map(pr => pr.id), roll: null, vs: null, margin: null, outcome: 'rotate',
          text: `${W.name} side out and rotate; ${W.rot[0].label} to serve.` });
      }
      const hi = Math.max(sc[0], sc[1]), lo = Math.min(sc[0], sc[1]);
      if (hi >= target && hi - lo >= P.match.winBy) break;
    }
    const winner = sc[0] > sc[1] ? 0 : 1;
    if (target === 25) {
      this.mbox.sets25++;
      this.mbox.loserScoreSum += Math.min(sc[0], sc[1]);
      if (Math.min(sc[0], sc[1]) >= 24) this.mbox.deuceSets++;
    }
    this.lastSetWinner = winner;
    const out = { n, target, score: [sc[0], sc[1]], winner };
    if (P.plans.enabled) out.plans = this.teams.map(t => Object.fromEntries(Object.keys(PLAN_OPTIONS).map(k => [k, t.tactics[k]])));
    if (this.log) out.rallies = rallies;
    return out;
  }

  subEvent(pre, t, outPr, inPr, reason) {
    t.box.subs++;
    if (this.log) pre.push({ type: 'substitution', team: t.idx, player: inPr.id, out: outPr.id, reason, roll: null, vs: null, margin: null, outcome: reason,
      text: `${t.name} substitution (${reason}): ${inPr.label} in for ${outPr.label}.` });
  }

  benchOf(t) {
    const out = [];
    for (const id of t.benchIds) {
      const pr = t.players.get(id);
      if (!t.spent.has(id) && !t.rot.includes(pr)) out.push(pr);
    }
    // starters that were substituted are tracked in spent, so they never appear here
    return out;
  }

  serveValue(pr) {
    const js = pr.ab['jump-serve'] | 0, jf = pr.ab['jump-float-serve'] | 0;
    const a = js ? this.AB['jump-serve'].serve : jf ? this.AB['jump-float-serve'].serve : null;
    return pr.s.Serve + (a ? a.powerByTier[js || jf] * a.valueWeight : 0);
  }

  mainStat(pr) {
    const s = pr.s;
    switch (pr.pos) {
      case 'S': return s.Set;
      case 'MB': return (s.Block + s.Spike) / 2;
      case 'Li': return (s.Pass + s.Dig) / 2;
      case 'OP': return s.Spike;
      default: return (s.Spike + s.Pass) / 2;
    }
  }

  preRally(serving, run, pre) {
    const P = this.P, sc = this.score;
    const max = P.match.subsPerSet;
    for (const t of this.teams) {
      // pinch server goes back out once the serve is lost
      if (t.pinch && serving !== t.idx && t.subsUsed < max) {
        const i = t.rot.indexOf(t.pinch.in);
        if (i >= 0) {
          t.rot[i] = t.pinch.out;
          t.subsUsed++;
          t.spent.add(t.pinch.in.id);
          this.subEvent(pre, t, t.pinch.in, t.pinch.out, 'pinch server returns');
        }
        t.pinch = null;
      }
      // fatigue swap, like for like
      if (t.subsUsed < max - 2) {
        for (let i = 0; i < 6; i++) {
          const pr = t.rot[i];
          if (t.pinch && (pr === t.pinch.in)) continue;
          const f = this.fatigue(pr);
          if (f > P.fatigue.subAt) continue;
          let best = null;
          for (const b of this.benchOf(t)) {
            if (b.pos !== pr.pos || this.fatigue(b) < 0) continue;
            if (this.mainStat(b) < this.mainStat(pr) + f * P.fatigue.subStatPerPen) continue;
            if (!best || this.mainStat(b) > this.mainStat(best)) best = b;
          }
          if (best) {
            t.rot[i] = best;
            t.subsUsed++;
            t.spent.add(pr.id);
            this.subEvent(pre, t, pr, best, 'fatigue');
            break;
          }
        }
      }
    }
    // pinch server, late in a close set
    const S = this.teams[serving];
    const hi = Math.max(sc[0], sc[1]);
    if (!S.pinch && run === 0 && this.setTarget - hi <= P.subs.pinchFromEnd && Math.abs(sc[0] - sc[1]) <= P.subs.pinchMaxDiff && S.subsUsed <= max - 2) {
      const server = S.rot[0];
      let best = null;
      for (const b of this.benchOf(S)) {
        if (b.pos === 'Li') continue;
        if (!best || this.serveValue(b) > this.serveValue(best)) best = b;
      }
      const weakest = S.rot.every(pr => this.serveValue(pr) >= this.serveValue(server));
      if (best && weakest && this.serveValue(best) >= this.serveValue(server) + P.subs.pinchMinGain) {
        S.rot[0] = best;
        S.subsUsed++;
        S.spent.add(server.id); // may only return for the pinch server
        S.pinch = { in: best, out: server };
        this.subEvent(pre, S, server, best, 'pinch server');
      }
    }
    // timeout after conceding a serving run
    const R = this.teams[1 - serving];
    if (run >= P.timeout.run && run % P.timeout.run === 0 && R.timeouts > 0) {
      R.timeouts--;
      R.box.timeouts++;
      S.iced = true;
      if (this.log) pre.push({ type: 'timeout', team: R.idx, player: null, roll: null, vs: null, margin: null, outcome: 'timeout',
        text: `${R.name} call a timeout after a ${run}-point serving run (score ${sc[0]}-${sc[1]}).` });
    }
    for (const t of this.teams) this.buildCourt(t, serving, pre);
  }

  buildCourt(t, serving, pre) {
    const c = t.rot.slice();
    let out = null;
    if (t.libero) {
      for (const i of [4, 5, 0]) {
        const pr = c[i];
        if (pr.pos === 'MB' && !(i === 0 && serving === t.idx)) {
          c[i] = t.libero;
          out = pr;
          break;
        }
      }
    }
    if (out !== t.liberoOut) {
      if (this.log) {
        const text = out
          ? `${t.name}: libero ${t.libero.label} in for ${out.label}${t.liberoOut ? `, ${t.liberoOut.label} back on` : ''}.`
          : `${t.name}: ${t.liberoOut.label} returns for libero ${t.libero.label}.`;
        pre.push({ type: 'libero_swap', team: t.idx, player: t.libero.id, in: out ? t.libero.id : t.liberoOut.id, out: out ? out.id : t.libero.id, replaced: out ? out.id : null,
          roll: null, vs: null, margin: null, outcome: out ? 'libero_in' : 'libero_out', text });
      }
      t.liberoOut = out;
    }
    t.court = c;
    t.front = [c[1], c[2], c[3]];
    t.back = [c[0], c[4], c[5]];
    t.setter = c.find(pr => pr.pos === 'S') || c.reduce((a, b) => (b.s.Set > a.s.Set ? b : a));
    const mid = t.front.find(pr => pr.pos === 'MB') || t.front.reduce((a, b) => (b.s.Block > a.s.Block ? b : a));
    const wings = t.front.filter(pr => pr !== mid);
    const right = wings.find(pr => pr.pos === 'OP' || pr.pos === 'S') || wings[0];
    t.mid = mid;
    t.rightB = right;
    t.leftB = wings.find(pr => pr !== right);
    let ace = null;
    for (const pr of t.front) if (pr !== t.setter && (!ace || pr.s.Spike > ace.s.Spike)) ace = pr;
    t.ace = ace;
    let cap = 0;
    for (const pr of c) cap = Math.max(cap, pr.ab['captain-reliability'] | 0);
    t.cap = cap;
  }

  account(res, serving) {
    const rs = res.rs, mb = this.mbox;
    const W = this.teams[res.winner], S = this.teams[serving], R = this.teams[1 - serving];
    W.box.points++;
    W.box.pointsByReason[res.reason] = (W.box.pointsByReason[res.reason] || 0) + 1;
    R.box.soOpp++;
    const st = S.box.serveByType[rs.serveType];
    st.n++;
    if (res.winner === serving) {
      S.box.pointsOnServe++;
      st.bp++;
    } else {
      R.box.so++;
      if (res.reason === 'serve_error' || rs.fbKill) R.box.fbsoIncl++;
    }
    if (rs.recSym) {
      const g = R.box.soByGrade[rs.recSym];
      g.n++;
      if (res.winner !== serving) g.won++;
    }
    if (rs.inPlay) {
      R.box.fbOpp++;
      if (rs.fbKill) R.box.fbKill++;
    }
    mb.rallies++;
    mb.netCrossings += rs.crossings;
    mb.contacts += rs.contacts;
    mb.attacks += rs.attacks;
    if (rs.attacks === 0) mb.ralliesNoAttack++;
    if (rs.attacks === 1) mb.ralliesEndFirstAttack++;
    if (rs.attacks >= 2) mb.rallies2plus++;
    if (rs.attacks >= 4) mb.rallies4plus++;
    if (rs.crossings > mb.longestRally) mb.longestRally = rs.crossings;
  }

  // ---------------------------------------------------------------- rally
  playRally(serving, pre) {
    const rs = { events: pre, crossings: 0, attacks: 0, contacts: 0, poss: [0, 0], serving, serveType: 'float', recSym: null, inPlay: false, fbKill: false };
    this.rs = rs;
    const sc = this.score;
    this.late = this.setTarget - Math.max(sc[0], sc[1]) <= this.P.clutch.scoreFromEnd && Math.abs(sc[0] - sc[1]) <= 3;
    this.clutch = this.late;
    this.longRally = false;
    let st = this.servePhase(this.teams[serving], this.teams[1 - serving], rs);
    while (st.reason === undefined) {
      if (rs.crossings >= this.P.match.maxNetCrossings) {
        st = { winner: st.next, reason: 'rally_cap' };
        break;
      }
      this.longRally = rs.crossings >= this.P.clutch.longRally;
      this.clutch = this.late || this.longRally;
      st = this.offence(this.teams[st.next], this.teams[1 - st.next], st.pass, rs);
    }
    return { winner: st.winner, reason: st.reason, rs };
  }

  receivers(R) {
    const prim = R.court.filter(pr => pr.pos === 'Li' || pr.pos === 'WS');
    if (prim.length < 3) {
      const rest = R.court.filter(pr => !prim.includes(pr) && pr !== R.setter).sort((a, b) => b.s.Pass - a.s.Pass);
      while (prim.length < 3 && rest.length) prim.push(rest.shift());
    }
    return prim;
  }

  servePhase(S, R, rs) {
    const P = this.P, AB = this.AB, sv = S.court[0];
    const jsT = sv.ab['jump-serve'] | 0, jfT = sv.ab['jump-float-serve'] | 0;
    const sPlan = S.tactics.servePlan, rPlan = R.tactics.receivePlan;
    const riskName = sPlan ? (sPlan === 'power' ? 'aggressive' : 'normal') : P.serve.risk[S.tactics.serveRisk] ? S.tactics.serveRisk : 'normal';
    const risk = P.serve.risk[riskName];
    const force = S.def.forceServe; // experiment hook: 'float' | 'jump-float' | 'jump'
    let type = 'float', power = P.serve.float.power, fault = P.serve.float.faultLine, powerStat = 0;
    const useJump = force ? force === 'jump' : jsT && (riskName !== 'safe' || !jfT);
    const useJf = force ? force === 'jump-float' : !useJump && jfT;
    if (useJump) {
      const a = AB['jump-serve'].serve, t = jsT || S.def.forceServeTier || 1;
      type = 'jump'; power = a.powerByTier[t]; fault = a.faultLineByTier[t]; powerStat = a.powerStat;
    } else if (useJf) {
      const a = AB['jump-float-serve'].serve, t = jfT || S.def.forceServeTier || 1;
      type = 'jump-float'; power = a.powerByTier[t]; fault = a.faultLineByTier[t]; powerStat = a.powerStat;
    }
    rs.serveType = type;
    const mods = [];
    M(mods, SERVE_LABEL[type], power);
    if (powerStat) M(mods, 'Power', powerStat * (sv.s.Power - 2.5));
    M(mods, `${riskName} serve`, risk.power);
    if (S.iced) {
      M(mods, 'iced by timeout', P.serve.timeoutIce);
      S.iced = false;
    }
    // target
    const prim = this.receivers(R);
    // Shield: two-passer receive. The weakest passer steps out; the other two cover the court.
    const shield = rPlan === 'shield' && prim.length >= 3;
    if (shield) prim.splice(prim.indexOf(prim.reduce((a, b) => (b.s.Pass < a.s.Pass ? b : a))), 1);
    const acc = clamp(P.serve.accuracy.base + P.serve.accuracy.perServe * (sv.s.Serve - 2.5) - (type === 'jump' ? 0.1 : 0), P.serve.accuracy.min, P.serve.accuracy.max);
    const strat = sPlan ? (sPlan === 'target' ? 'weakest' : 'any') : S.tactics.serveTarget;
    let rc, seam = false, aimed = false;
    if (this.rng() < P.serve.otherReceiverChance) {
      const others = R.court.filter(pr => !prim.includes(pr) && pr !== R.setter);
      rc = others.length ? others[Math.floor(this.rng() * others.length)] : prim[Math.floor(this.rng() * prim.length)];
    } else if (this.rng() < acc) {
      aimed = true;
      if (strat === 'any') rc = prim[Math.floor(this.rng() * prim.length)];
      else if (strat === 'zone') rc = prim.find(pr => R.front.includes(pr)) || prim[0];
      else if (strat === 'ace') {
        const i = Math.floor(this.rng() * (prim.length - 1));
        rc = prim[i].s.Pass <= prim[i + 1].s.Pass ? prim[i] : prim[i + 1];
        seam = true;
      } else {
        const eff = pr => pr.s.Pass + (type !== 'jump' && pr.ab['overhand-pass'] ? AB['overhand-pass'].receiveVsFloat : 0);
        rc = prim.reduce((a, b) => (eff(b) < eff(a) ? b : a));
      }
    } else if (strat === 'ace') rc = prim.reduce((a, b) => (b.s.Pass > a.s.Pass ? b : a));
    else rc = prim[Math.floor(this.rng() * prim.length)];

    const roll = this.check(sv, 'Serve', sv.s.Serve, mods);
    sv.load += type === 'float' ? P.fatigue.load.float : P.fatigue.load.jumpServe;
    sv.box.serves++;
    S.box.serves++;
    rs.contacts++;
    const thr = fault + risk.fault + (P.serve.targetFault[strat] || 0);
    const st = S.box.serveByType[type];
    const base = { type: 'serve', team: S.idx, player: sv.id, serveType: type, serveRisk: riskName, target: rc.id, targetMode: aimed ? strat : 'unaimed', faultAt: thr, roll, vs: null, margin: null };
    if (this.lowRoll(roll, thr, true)) {
      sv.box.serveErrors++;
      S.box.serveErrors++;
      st.err++;
      this.ev({ ...base, outcome: 'fault', text: `${sv.label} ${SERVE_VERB[type]}: ${rollText(roll)} - serve error.` });
      return { winner: R.idx, reason: 'serve_error' };
    }
    rs.crossings = 1;
    this.ev({ ...base, outcome: 'in', text: `${sv.label} ${SERVE_VERB[type]} at ${rc.label}${seam ? ' (seam)' : ''}: ${rollText(roll)}.` });

    // receive
    const rmods = [];
    if (type !== 'jump' && rc.ab['overhand-pass']) M(rmods, 'overhand-pass', AB['overhand-pass'].receiveVsFloat);
    if (seam) M(rmods, 'seam', P.serve.seamPenalty);
    if (sv.ab['left-handed'] && (AB['left-handed'].serveSpinOn || [type]).includes(type)) M(rmods, 'left-handed spin', -AB['left-handed'].serveSpin);
    if (sPlan) {
      M(rmods, `facing ${sPlan} serving`, -(P.plans.serveBase[sPlan] || 0));
      if (rPlan) M(rmods, `${rPlan} formation`, RECV_BEATS[rPlan] === sPlan ? (rPlan === 'shield' ? P.plans.shield.targetHit : P.plans.receive.hit) : RECV_LOSES[rPlan] === sPlan ? P.plans.receive.miss : 0);
    }
    if (shield && prim.includes(rc)) M(rmods, 'two-passer coverage', -P.plans.shield.penalty);
    if (sv.flex?.has('spin')) M(rmods, 'spin', AB.flexibility.spin);
    if (this.aura(sv, 'serve')) M(rmods, 'aura', AB.aura.penalty);
    M(rmods, 'antagonize', this.antag(rc, sv, 'Pass'));
    const rr = this.check(rc, 'Pass', rc.s.Pass, rmods);
    rc.load += P.fatigue.load.receive;
    rs.contacts++;
    const m = r2(roll.total - rr.total);
    const B = P.receive;
    const rev = { type: 'receive', team: R.idx, player: rc.id, roll: rr, vs: roll, margin: r2(-m) };
    const head = `${rc.label} receives: ${rollText(rr)} vs ${roll.total} -> serve margin ${sg(m)}`;
    const rec = sym => {
      rc.box.rec[sym]++;
      R.box.rec[sym]++;
      rs.recSym = sym;
    };
    if (m >= B.shank) {
      const clean = m >= B.ace;
      rec('=');
      sv.box.aces++; sv.box.points++; S.box.aces++; st.ace++;
      this.ev({ ...rev, passGrade: -1, passSymbol: '=', passName: 'error', outcome: clean ? 'ace' : 'shank', text: `${head}: ${clean ? 'clean ace' : 'shanked out of play, ace'}.` });
      return { winner: S.idx, reason: clean ? 'ace' : 'reception_error' };
    }
    rs.inPlay = true;
    if (m >= B.over) {
      rec('/');
      const tight = m >= B.overTight;
      this.ev({ ...rev, passGrade: 0, passSymbol: '/', passName: 'overpass', outcome: tight ? 'overpass_tight' : 'overpass', text: `${head}: overpass (/)${tight ? ', tight to the net' : ' - free ball for ' + S.name}.` });
      rs.crossings++;
      if (tight) {
        const att = S.front.reduce((a, b) => (b.s.Spike > a.s.Spike ? b : a));
        return this.attackPhase(S, R, { pr: att, route: 'overpass', tempo: 1, side: 'middle', back: false }, { q: 'ok', pass: { grade: 4, kind: 'direct', by: null }, setter: null, blockers: [], late: false, well: false, quickLive: false }, rs);
      }
      return { next: S.idx, pass: { grade: 4, far: false, by: null, kind: 'free' } };
    }
    let grade, far = false;
    if (m >= B.poor) {
      grade = 1;
      far = m >= B.poorFar;
    } else if (m >= B.medium) grade = 2;
    else if (m >= B.good) grade = 3;
    else grade = 4;
    const G = GRADE[grade];
    rec(G.sym);
    this.ev({ ...rev, passGrade: grade, passSymbol: G.sym, passName: G.name, far, outcome: G.name, text: `${head}: ${G.name} pass (${G.sym})${far ? ', far off the net' : ''}.` });
    return { next: R.idx, pass: { grade, far, by: rc.id, kind: 'serve' } };
  }

  // ---------------------------------------------------------------- set selection
  buildOptions(T, setter, eg, pass, emergency) {
    const AB = this.AB, o = [];
    const add = (pr, route, tempo, side, back) => o.push({ pr, route, tempo, side, back: !!back });
    const fast = eg >= 2 && !emergency;
    for (const pr of T.front) {
      if (pr === setter || pr.pos === 'S' || pr.pos === 'Li') continue;
      const passer = pr.id === pass.by;
      if (pr.pos === 'MB') {
        const t = pr.ab['route-running-mb'] | 0, R = AB['route-running-mb'];
        if (passer || emergency || eg < 3) continue;
        add(pr, 'A', 1, 'middle');
        if (t >= R.routes.B) add(pr, 'B', 1, 'middle');
        if (t >= R.routes.C) add(pr, 'C', 1, 'middle');
        if (t >= R.routes.slide) add(pr, 'slide', 1, 'right');
        if (t >= R.routes.minus && setter.s.Set >= R.minusSetterSet && eg >= 4) add(pr, 'minus', 0, 'middle');
      } else if (pr.pos === 'OP') {
        const t = pr.ab['route-running-ws'] | 0;
        add(pr, 'high-right', 3, 'right');
        if (fast && !passer && t >= AB['route-running-ws'].routes['fast-right']) add(pr, 'fast-right', 2, 'right');
      } else {
        const t = pr.ab['route-running-ws'] | 0, R = AB['route-running-ws'];
        add(pr, 'high-outside', 3, 'left');
        if (fast && !passer && t >= R.routes.go) add(pr, 'go', 2, 'left');
        if (fast && !passer && t >= R.routes['cut-in']) add(pr, 'cut-in', 2, 'middle');
      }
    }
    for (const pr of T.back) {
      if (pr === setter || pr.pos === 'S' || pr.pos === 'Li' || pr.pos === 'MB') continue;
      const t = pr.ab['backrow-attack'] | 0, R = AB['backrow-attack'];
      if (!t || pr.id === pass.by) continue;
      if (pr.pos === 'OP') {
        if (t >= R.routes.D && eg >= 2) add(pr, 'D', eg >= 3 ? 2 : 3, 'right', true);
      } else if (fast) {
        if (t >= R.routes.pipe) add(pr, 'pipe', 2, 'middle', true);
        if (t >= R.routes.bic && eg >= 3) add(pr, 'bic', 1, 'middle', true);
      }
    }
    if (!emergency && setter === T.setter && T.front.includes(setter) && setter.ab['setter-dumps'] && eg >= 3) add(setter, 'dump', 1, 'middle');
    return o;
  }

  chooseOption(T, setter, opts, eg) {
    const A = this.P.setAI, tac = A.tactic[T.tactics.tempo] || A.tactic.balanced;
    const temp = Math.max(0.6, A.temp - 0.25 * (setter.s.IQ - 2.5));
    const w = opts.map(o => {
      let s = o.route === 'dump' ? o.pr.s.Set * A.spikeWeight + A.dump + (this.AB['setter-dumps'].chooseByTier[o.pr.ab['setter-dumps'] | 0] || 0) : o.pr.s.Spike * A.spikeWeight;
      if (o.tempo === 2 && !o.back) s += this.AB['route-running-ws'].chooseByTier[o.pr.ab['route-running-ws'] | 0] || 0;
      s += A.tempoValue[o.tempo] + (o.back ? A.backRow : 0) + (o.tempo <= 2 ? tac.fast : tac.high) + A.fatigueWeight * this.fatigue(o.pr);
      if (o.tempo <= 1 && eg === 3) s -= 0.6;
      if (T.tactics.offencePlan && attackClass(o) === T.tactics.offencePlan) s += this.P.plans.offenceBias;
      return Math.exp(s / temp);
    });
    return this.pick(opts, w);
  }

  offence(T, D, pass, rs) {
    const P = this.P, AB = this.AB;
    rs.poss[T.idx]++;
    if (pass.kind === 'free') rs.contacts++; // the uncontested first contact on a free ball
    const real = T.setter;
    let emergency = pass.by === real.id || (pass.grade === 1 && pass.far);
    let eg = pass.grade, upgraded = false;
    const at = real.ab['athletic-setting'] | 0;
    if (at && pass.by !== real.id && pass.kind !== 'free' && eg < 4) {
      if (this.rng() < AB['athletic-setting'].upgradeBase + AB['athletic-setting'].upgradePerTier * at) {
        upgraded = true;
        if (pass.grade === 1 && pass.far) emergency = false;
        else eg++;
      }
    }
    let setter = real;
    if (emergency) {
      let best = null, bs = -1;
      for (const pr of T.court) {
        if (pr === real || pr.id === pass.by) continue;
        const s = (pr.ab['emergency-setting'] | 0) * 10 + (pr.pos === 'Li' ? 5 : 0) + pr.s.Set;
        if (s > bs) { bs = s; best = pr; }
      }
      setter = best;
      eg = AB['emergency-setting'].gradeByTier?.[setter.ab['emergency-setting'] | 0] || 1;
      T.box.emergencySets++;
    }
    const opts = this.buildOptions(T, setter, eg, pass, emergency && eg < 2);
    const sym = GRADE[pass.grade].sym;
    if (!opts.length) return this.freeball(T, D, setter, rs, 'no attacker available');
    // threats
    const attackers = new Set(), fastAtt = new Set();
    let quickLive = false;
    for (const o of opts) {
      attackers.add(o.pr);
      if (o.tempo <= 2) fastAtt.add(o.pr);
      if (o.tempo <= 1 && o.pr.pos === 'MB') quickLive = true;
    }
    const nThreat = eg <= 1 ? 1 : attackers.size;
    T.box.optionsN++;
    T.box.optionsSum += nThreat;
    T.box.routesSum += opts.length;
    const og = T.box.optionsByGrade[sym];
    og.n++;
    og.sum += nThreat;
    if (quickLive) T.box.quickLive++;
    const opt = this.chooseOption(T, setter, opts, eg);
    if (quickLive && opt.tempo <= 1 && opt.pr.pos === 'MB') T.box.quickSet++;
    const live = this.log ? opts.map(o => ({ player: o.pr.id, route: o.route, tempo: o.tempo, backRow: o.back })) : null;
    const setBase = { type: 'set', team: T.idx, player: setter.id, emergency, passGrade: pass.grade, passSymbol: sym, effectiveGrade: eg, athleticUpgrade: upgraded,
      liveOptions: live, threats: nThreat, chosen: { player: opt.pr.id, route: opt.route, tempo: opt.tempo, backRow: opt.back } };
    let q = 'ok';
    rs.contacts++;
    setter.load += P.fatigue.load.set;
    if (opt.route === 'dump') {
      this.ev({ ...setBase, roll: null, vs: null, margin: null, outcome: 'dump', text: `${setter.label} has ${opts.length} routes live (${nThreat} threats) and goes for the dump on two.` });
    } else {
      const mods = [];
      if (emergency) {
        M(mods, 'emergency bump set', P.set.emergencyPenalty);
        M(mods, 'emergency-setting', tv(setter, AB, 'emergency-setting', 'setByTier'));
      }
      if (setter.chem && pass.by && setter.chem.has(T.players.get(pass.by))) M(mods, 'teammate-chemistry', AB['teammate-chemistry'].bonus);
      const dmods = [];
      M(dmods, `pass ${GRADE[eg].sym}`, P.set.gradeDC[eg]);
      M(dmods, opt.route, P.set.routeDC[opt.route] || 0);
      if (opt.tempo <= 1 && eg === 3) M(dmods, 'quick off a + pass', P.set.quickOnGoodPass);
      if (upgraded) M(dmods, 'stretched (athletic)', P.set.upgradeGradePenalty);
      M(dmods, `${T.tactics.tempo} tempo`, (P.set.tempoTactic[T.tactics.tempo] || 0) + (P.set.tempoTacticByGrade[T.tactics.tempo]?.[eg] || 0));
      let dcv = P.set.baseDC;
      for (const d of dmods) dcv += d.value;
      const dc = this.dc('Set DC', dcv, dmods);
      const roll = this.check(setter, 'Set', setter.s.Set, mods);
      const m = r2(roll.total - dc.total);
      setter.box.sets++;
      T.box.sets++;
      const head = `${setter.label} ${emergency ? 'emergency-sets' : 'sets'} ${opt.route} to ${opt.pr.label} (${opts.length} routes, ${nThreat} threats live): ${rollText(roll)} vs DC ${dc.total}`;
      if (this.lowRoll(roll, emergency ? P.set.emergencyErrorFace : P.set.errorFace)) {
        setter.box.setErrors++;
        T.box.setErrors++;
        this.ev({ ...setBase, roll, vs: dc, margin: m, outcome: 'ball_handling_error', text: `${head}: ball-handling error (kept die ${roll.kept}).` });
        return { winner: D.idx, reason: 'ball_handling' };
      }
      q = m >= P.set.perfectAt ? 'perfect' : m >= P.set.okAt ? 'ok' : 'poor';
      T.box.setQuality[q]++;
      this.ev({ ...setBase, roll, vs: dc, margin: m, setQuality: q, outcome: q, text: `${head} -> ${sg(m)}: ${q} set.` });
      if (emergency && q === 'poor') return this.freeball(T, D, opt.pr, rs, 'the set drifts off - only a free ball over');
    }
    // block read
    const br = this.blockRead(T, D, setter, opt, opts, nThreat, fastAtt.size, q, eg, quickLive);
    return this.attackPhase(T, D, opt, { q, pass, setter, blockers: br.blockers, late: br.late, well: br.well, standing: br.standing, quickLive }, rs);
  }

  freeball(T, D, pr, rs, why) {
    rs.crossings++;
    rs.contacts++;
    T.box.freeballs++;
    this.ev({ type: 'freeball', team: T.idx, player: pr ? pr.id : null, roll: null, vs: null, margin: null, outcome: 'freeball', text: `${T.name}: ${why}; free ball to ${D.name}.` });
    return { next: D.idx, pass: { grade: 4, far: false, by: null, kind: 'free' } };
  }

  // ---------------------------------------------------------------- block read
  blockRead(T, D, setter, opt, opts, nThreat, nFast, q, eg, quickLive) {
    const P = this.P, AB = this.AB, De = P.deception;
    const dmods = [];
    let combo = null, optionBonus = 0, variety = 0;
    if (De.enabled) {
      optionBonus = De.options[Math.min(5, nThreat)];
      M(dmods, `${nThreat} threat${nThreat > 1 ? 's' : ''}`, optionBonus);
      if (eg >= 2) {
        variety = Math.min(De.varietyCap, De.varietyPerRoute * (opts.length - nThreat));
        M(dmods, 'route variety', variety);
        const pc = setter.ab.playcalling | 0;
        if (pc && nFast >= 2) {
          const c = AB.playcalling.combos[pc];
          combo = { name: c.name, bonus: r2(c.bonus * (eg === 3 ? AB.playcalling.goodPassFactor : 1)) };
          M(dmods, `combo: ${c.name}`, combo.bonus);
        }
      }
    }
    const form = setter === T.setter ? tv(setter, AB, 'setting-form', 'deceptionByTier') : 0;
    M(dmods, 'setting-form', form);
    M(dmods, opt.tempo <= 1 ? '1st tempo' : opt.tempo === 2 ? '2nd tempo' : 'high ball', De.tempo[opt.tempo]);
    M(dmods, `${T.tactics.tempo} tempo offence`, (De.tactic[T.tactics.tempo] || 0) + (De.tacticByGrade[T.tactics.tempo]?.[eg] || 0));
    if (q === 'poor') M(dmods, 'poor set', De.poorSet);
    if (q === 'perfect') M(dmods, 'perfect set', De.perfectSet);
    let decSum = 0;
    for (const d of dmods) decSum += d.value;
    const dis = this.check(setter, 'Set/IQ', (setter.s.Set + setter.s.IQ) / 2, dmods);
    const reader = D.mid;
    const rmods = [];
    M(rmods, 'read-block', tv(reader, AB, 'read-block', 'readByTier'));
    if (P.height.readPer10cm && reader.p.heightCm && opt.tempo <= 2) M(rmods, 'height: less ground to cover', clamp(((reader.p.heightCm - P.height.wallRefCm) / 10) * P.height.readPer10cm * (opt.tempo === 2 ? 0.5 : 1), -P.height.wallMax, P.height.wallMax));
    const oPlan = T.tactics.offencePlan, bPlan = D.tactics.blockPlan;
    if (oPlan && attackClass(opt) === oPlan) {
      M(rmods, `${oPlan} offence`, -(P.plans.offenceBase[oPlan] || 0));
      if (bPlan) M(rmods, `${bPlan} block`, BLOCK_BEATS[bPlan] === oPlan ? P.plans.block[oPlan] : BLOCK_LOSES[bPlan] === oPlan ? -P.plans.block[oPlan] : 0);
    }
    const scheme = D.tactics.blockScheme;
    const isQuick = opt.tempo <= 1 && opt.pr.pos === 'MB';
    if (scheme === 'commit') M(rmods, isQuick ? 'commit: on the quick' : 'commit: wrong man', isQuick ? P.read.scheme.commit.hit : P.read.scheme.commit.miss);
    else if (scheme === 'stack') {
      const hit = opt.pr === T.ace && !opt.back;
      M(rmods, hit ? 'stack: on the ace' : 'stack: away from the ball', hit ? P.read.scheme.stack.hit : P.read.scheme.stack.miss);
    }
    let guess = null;
    if (reader.ab['guess-blocking'] && decSum >= AB['guess-blocking'].useAtDeception) {
      guess = this.rng() < AB['guess-blocking'].rightChance;
      M(rmods, guess ? 'guess: right' : 'guess: wrong', guess ? AB['guess-blocking'].hit : AB['guess-blocking'].miss);
    }
    if (reader.ab['swing-block'] && opt.tempo <= 1) M(rmods, 'swing-block: slow to the quick', AB['swing-block'].quickRead || 0);
    if (T.front.some(pr => this.aura(pr, 'read'))) M(rmods, 'aura', AB.aura.penalty);
    const rd = this.check(reader, 'IQ/Speed', (reader.s.IQ + reader.s.Speed) / 2, rmods);
    const r = r2(rd.total - dis.total);
    const bands = P.read.bands[opt.tempo];
    let n = 0, last = -99;
    for (const b of bands) if (r >= b) { n++; last = b; }
    if (opt.route === 'dump') n = Math.min(n, 1);
    let late = n >= 1 && r < last + P.read.lateBand && last > -50;
    const well = n >= 1 && r >= last + P.read.wellFormedAt;
    let doubleJump = false;
    const dj = reader.ab['double-jump'] | 0;
    const cap = opt.route === 'dump' ? 1 : opt.tempo <= 1 ? 2 : 3;
    const covers = AB['double-jump'].coversByTier[dj] || [];
    const djBall = opt.route === 'bic' ? 'bic' : opt.tempo === 3 ? 'high' : opt.tempo === 2 ? '2nd' : null;
    const stands = reader.ab['standing-block'] && dj >= AB['standing-block'].needsDoubleJump;
    let standing = null;
    if (dj && quickLive && !isQuick && covers.includes(djBall) && n < cap && n < AB['double-jump'].maxBlockers) {
      n++;
      if (stands) {
        late = false;
        standing = reader;
      } else late = late || AB['double-jump'].arrivesLate;
      doubleJump = true;
    }
    // who blocks
    const order = opt.side === 'left' ? [D.rightB, D.mid, D.leftB] : opt.side === 'right' ? [D.leftB, D.mid, D.rightB]
      : [D.mid, ...(D.leftB.s.Block >= D.rightB.s.Block ? [D.leftB, D.rightB] : [D.rightB, D.leftB])];
    let blockers = order.slice(0, n);
    if (doubleJump && !blockers.includes(D.mid)) blockers = [...order.filter(pr => pr !== D.mid).slice(0, n - 1), D.mid];
    if (stands && !standing && isQuick && late && blockers[blockers.length - 1] === reader) {
      late = false;
      standing = reader;
    }
    // stats
    const tb = T.box;
    const sit = isQuick && eg === 4 ? 'quick#' : opt.back && (opt.route === 'pipe' || opt.route === 'bic') ? 'pipe'
      : !opt.back && opt.tempo === 2 && eg >= 3 && quickLive ? 'fastPin' : !opt.back && opt.tempo === 3 && eg === 2 && !quickLive ? 'pin!' : eg === 1 ? 'high-' : null;
    if (sit) tb.blockersBy[sit][n]++;
    const midHeld = !blockers.includes(D.mid) || (late && blockers[blockers.length - 1] === D.mid);
    if (quickLive && !isQuick && opt.route !== 'dump') {
      tb.heldOpp++;
      if (midHeld) tb.held++;
    }
    if (this.log) {
      this.ev({ type: 'block_read', team: D.idx, player: reader.id, roll: rd, vs: dis, margin: r, tempo: opt.tempo, scheme,
        deception: { threats: nThreat, routes: opts.length, optionBonus, variety: r2(variety), settingForm: r2(form), combo, tempoBonus: De.tempo[opt.tempo], total: r2(decSum) },
        thresholds: bands.map(r2), blockers: blockers.map(b => b.id), blockerCount: n, late, wellFormed: well, doubleJump, standingBlock: !!standing, guess, middleHeld: midHeld,
        outcome: `${n}_blockers`,
        text: `${reader.label} reads: ${rollText(rd)} vs disguise ${rollText(dis)} (${D.name === T.name ? '' : setter.label}) -> ${sg(r)}: ${n === 0 ? 'nobody up' : n === 1 ? 'single block' : n === 2 ? 'double block' : 'triple block'}${n ? ' (' + blockers.map(b => b.label).join(', ') + ')' : ''}${late ? ', closing late' : well ? ', well formed' : ''}${standing ? `, ${reader.label} blocks standing` : ''}${combo ? ` [${combo.name}]` : ''}.` });
    }
    return { blockers, late, well, standing };
  }

  // ---------------------------------------------------------------- attack / block / dig
  chooseShot(att, n, q, opt) {
    if (opt.route === 'dump') return 'dump';
    if (n === 0 || opt.route === 'overpass') return 'power';
    const Sh = this.P.shots, iq = 1 + 0.2 * (att.s.IQ - 2.5), aw = Sh.abilityWeight * iq;
    const w = [
      Sh.power.weight + aw * (att.ab['block-breaker'] | 0) + (n === 1 ? 0.4 : 0),
      Sh.angle.weight + aw * (att.ab['hitting-angles'] | 0),
      (n >= 2 ? Sh.tool.weightMulti : Sh.tool.weight) + aw * (att.ab['tooling-the-block'] | 0),
      (Sh.tip.weight + (q === 'poor' ? Sh.tip.weightPoorSet : 0) + (n >= 3 ? Sh.tip.weightTriple : 0)) * iq,
    ];
    return this.pick(['power', 'angle', 'tool', 'tip'], w);
  }

  attackPhase(T, D, opt, ctx, rs) {
    const P = this.P, AB = this.AB, A = P.attack, Sh = P.shots;
    const att = opt.pr, blockers = ctx.blockers, n = blockers.length, q = ctx.q, pass = ctx.pass;
    const shot = this.chooseShot(att, n, q, opt);
    const transition = pass.kind === 'dig' || pass.kind === 'cover';
    const dump = shot === 'dump';
    const mods = [];
    M(mods, `${q} set`, A.setQuality[q]);
    if (pass.grade === 1) M(mods, 'out of system', A.poorPass);
    if (pass.grade === 1 || q === 'poor') M(mods, 'out-of-system-hitting', tv(att, AB, 'out-of-system-hitting', 'attackByTier'));
    if (opt.back) M(mods, 'back-row attack', AB['backrow-attack'].attackByTier[att.ab['backrow-attack'] | 0] || 0);
    if (att.id === pass.by) M(mods, 'passed first', A.firstContact);
    if (opt.tempo <= 1 && att.pos === 'MB') M(mods, 'route-running-mb', tv(att, AB, 'route-running-mb', 'attackByTier'));
    if (opt.tempo === 2 && !opt.back) M(mods, 'route-running-ws', tv(att, AB, 'route-running-ws', 'attackByTier'));
    if (att.ab['left-handed']) M(mods, 'left-handed', dump ? AB['left-handed'].dump : opt.side === 'right' ? AB['left-handed'].rightSide : opt.side === 'left' ? AB['left-handed'].leftSide : 0);
    if (opt.route === 'overpass') M(mods, 'overpass on top of the net', A.overpass);
    if (dump) M(mods, 'setter-dumps', tv(att, AB, 'setter-dumps', 'attackByTier'));
    const prevTouch = dump ? (pass.by ? T.players.get(pass.by) : null) : ctx.setter !== att ? ctx.setter : null;
    if (att.chem && prevTouch && att.chem.has(prevTouch)) M(mods, 'teammate-chemistry', AB['teammate-chemistry'].bonus);
    if (blockers.some(b => this.aura(b, 'block')) || (n === 1 && this.aura(blockers[0], 'soleBlock'))) M(mods, 'aura', AB.aura.penalty);
    const antStat = dump ? 'Set' : 'Spike';
    M(mods, 'antagonize', Math.min(0, ...blockers.map(b => this.antag(att, b, antStat))));
    const F = AB.flexibility, rotates = !dump && att.flex?.has('midair-rotation') && n >= F.rotationMinBlockers;
    if (rotates) M(mods, 'midair rotation', F.rotation);
    let lead = null;
    if (n && shot !== 'tip') {
      // Height vs tempo: on faster sets neither side gets a full jump, so standing reach
      // (1.3 x height) counts for more. Fractions of 1 reproduce the plain reach comparison.
      const H = P.height, quick = opt.tempo <= 1;
      const fB = H.blockJump[opt.tempo] ?? 1, fA = H.attackJump[opt.tempo] ?? 1;
      const partial = (p, full, f) => (p.heightCm ? 1.3 * p.heightCm + f * (full - 1.3 * p.heightCm) : full);
      let reach = 0;
      for (const b of blockers) {
        if (!lead || b.s.Block > lead.s.Block) lead = b;
        const sw = AB['swing-block'];
        const full = b.ab['swing-block'] && b.p.heightCm && b.p.spikeReachCm ? b.p.blockReachCm + (sw.verticalShare - sw.baseVerticalShare) * (b.p.spikeReachCm - 1.3 * b.p.heightCm) : b.p.blockReachCm;
        const br = b === ctx.standing ? partial(b.p, full, 0) : partial(b.p, full, fB * (b === blockers[0] ? 1 : b.ab['swing-block'] ? sw.travelJump ?? H.helpJump : H.helpJump));
        if (br > reach) reach = br;
      }
      if (!dump && att.p.spikeReachCm && reach) {
        const centre = (1 - fB) * 0.85 * H.refVerticalCm - (1 - fA) * H.refVerticalCm;
        const scale = quick ? H.quickReachScale : 1;
        let rm = ((partial(att.p, att.p.spikeReachCm, fA) - reach - centre) / 10) * A.reachPer10cm * scale;
        if (rotates && rm < 0) rm *= F.rotationReachShare;
        M(mods, 'reach', clamp(rm, A.reachMin * scale, A.reachMax * scale));
      }
      if (shot === 'power') { if (ctx.late || !ctx.well) M(mods, 'block-breaker', tv(att, AB, 'block-breaker', 'attackByTier')); }
      else if (shot === 'angle') M(mods, 'angle shot', Sh.angle.vsBlock + tv(att, AB, 'hitting-angles', 'attackByTier'));
      else if (shot === 'tool') M(mods, 'tool shot', att.ab['tooling-the-block'] ? tv(att, AB, 'tooling-the-block', 'attackByTier') : Sh.tool.untrained);
    }
    const roll = this.check(att, dump ? 'Set' : 'Spike', dump ? att.s.Set : att.s.Spike, mods);
    att.load += dump ? P.fatigue.load.set : P.fatigue.load.attack;
    rs.attacks++;
    rs.contacts++;
    rs.crossings++;
    // bookkeeping buckets
    const tb = T.box;
    const sym = pass.kind === 'direct' ? 'direct' : GRADE[pass.grade].sym;
    const tempoKey = opt.tempo <= 1 ? 1 : opt.tempo;
    const firstBall = pass.kind === 'serve' && rs.poss[T.idx] === 1;
    const isQuick = opt.tempo <= 1 && att.pos === 'MB';
    const buckets = [tb.killByGrade[sym], tb.killByBlockers[n], tb.killByTempo[tempoKey], tb.killByPos[att.pos] || tb.killByPos.WS];
    if (firstBall) buckets.push(tb.soKillByTempo[tempoKey]);
    if (isQuick) buckets.push(tb.quickAtt);
    else if (!opt.back && !dump && opt.route !== 'overpass') buckets.push(tb.pinAtt);
    for (const b of buckets) b.att++;
    att.box.att++;
    tb.att++;
    tb.shots[shot]++;
    const abase = { type: 'attack', team: T.idx, player: att.id, route: opt.route, tempo: opt.tempo, shot, setQuality: q, passSymbol: sym, blockers: blockers.map(b => b.id), blockersFaced: n, roll, vs: null, margin: null };
    const ahead = `${att.label} ${dump ? 'dumps' : shot === 'tip' ? 'tips' : shot === 'tool' ? 'swings for the hands' : shot === 'angle' ? 'cuts the angle' : 'swings'} (${opt.route}, ${n} up): ${rollText(roll)}`;
    let errAt = dump ? A.errorLine.ok + Sh.dump.errorLine : A.errorLine[q] + (shot === 'tip' ? Sh.tip.errorLine : shot === 'angle' && !att.ab['hitting-angles'] ? Sh.angle.errorLine : 0);
    if (opt.route === 'overpass') errAt = A.overpassErrorLine;
    else if (transition && !dump) errAt += P.transition.errorLine;
    if (this.lowRoll(roll, errAt, true)) {
      for (const b of buckets) b.err++;
      att.box.attErrors++;
      tb.attErrors++;
      this.ev({ ...abase, errorAt: errAt, outcome: 'error', text: `${ahead} - hit ${roll.dice[0] % 2 ? 'out' : 'into the net'}.` });
      return { winner: D.idx, reason: 'attack_error' };
    }
    this.ev({ ...abase, errorAt: errAt, outcome: 'in', text: `${ahead}.` });
    const kill = (how) => {
      for (const b of buckets) b.kills++;
      att.box.kills++;
      att.box.points++;
      tb.kills++;
      if (ctx.setter && ctx.setter !== att) { ctx.setter.box.assists++; tb.assists++; }
      if (firstBall) rs.fbKill = true;
      return { winner: T.idx, reason: how };
    };
    // --- block
    const heatMods = [];
    if (n && shot !== 'tip') {
      const B = P.block, bmods = [];
      M(bmods, 'block base', B.base);
      M(bmods, `${n} blockers`, B.blockers[n] || 0);
      M(bmods, opt.tempo <= 1 ? 'quick tempo' : opt.tempo === 2 ? '2nd tempo' : '', B.tempo[opt.tempo] || 0);
      if (opt.tempo <= 1 && P.height.wallPer10cm && lead.p.heightCm) M(bmods, 'height at the net', clamp(((lead.p.heightCm - P.height.wallRefCm) / 10) * P.height.wallPer10cm, -P.height.wallMax, P.height.wallMax));
      if (P.height.closePer10cm && n >= 2 && D.mid !== blockers[0] && blockers.includes(D.mid) && D.mid.p.heightCm) M(bmods, 'tall middle closing', clamp(((D.mid.p.heightCm - P.height.wallRefCm) / 10) * P.height.closePer10cm * (opt.tempo === 3 ? P.height.closeHighBall : 1), -P.height.wallMax, P.height.wallMax));
      if (ctx.late) M(bmods, 'late close', B.late);
      if (ctx.standing) M(bmods, 'standing block', AB['standing-block'].standingClose);
      if (ctx.well) M(bmods, 'well formed', B.wellFormed);
      if (this.aura(att, 'spike')) M(bmods, 'aura', AB.aura.penalty);
      M(bmods, 'antagonize', this.antag(lead, att, 'Block'));
      const br = this.check(lead, 'Block', lead.s.Block, bmods);
      for (const b of blockers) b.load += P.fatigue.load.block;
      const bm = r2(roll.total - br.total);
      const toolLow = B.softAt - (shot === 'tool' ? tv(att, AB, 'tooling-the-block', 'bandByTier') : 0);
      const bbase = { type: 'block', team: D.idx, player: lead.id, blockers: blockers.map(b => b.id), roll: br, vs: roll, margin: r2(-bm) };
      const bhead = `${n === 1 ? lead.label : `${lead.label} +${n - 1}`} block${n === 1 ? 's' : ''}: ${rollText(br)} vs ${roll.total} -> attack margin ${sg(bm)}`;
      if (shot === 'tool' && bm > toolLow && bm < B.cleanAt) {
        rs.contacts++;
        lead.box.blockTouches++;
        D.box.blockTouches++;
        this.ev({ ...bbase, outcome: 'tool', text: `${bhead}: tooled off the hands and out - point ${T.name}.` });
        return kill('kill');
      }
      if (bm <= B.stuffAt) {
        rs.contacts++;
        this.ev({ ...bbase, outcome: 'stuff', text: `${bhead}: STUFFED.` });
        // cover
        let cv = null;
        for (const pr of T.court) {
          if (pr === att) continue;
          const s = (pr.ab['block-follow'] | 0) * 10 + (pr.pos === 'Li' ? 2 : 0) + pr.s.Dig;
          if (!cv || s > cv.s) cv = { pr, s };
        }
        cv = cv.pr;
        const cmods = [];
        M(cmods, 'block-follow', tv(cv, AB, 'block-follow', 'coverByTier'));
        M(cmods, 'hustle', tv(cv, AB, 'hustle', 'coverByTier'));
        const depth = r2(B.stuffAt - bm);
        const cdm = [];
        M(cdm, 'stuff depth', depth);
        const cdc = this.dc('Cover DC', P.cover.dc + depth, cdm);
        const cr = this.check(cv, 'Dig', cv.s.Dig, cmods);
        const cm = r2(cr.total - cdc.total);
        if (cm >= 0) {
          rs.contacts++;
          rs.crossings++;
          tb.covers++;
          tb.continues++;
          lead.box.blockTouches++;
          D.box.blockTouches++;
          const g = cm >= P.cover.perfectAt ? 3 : 2;
          this.ev({ type: 'cover', team: T.idx, player: cv.id, roll: cr, vs: cdc, margin: cm, passGrade: g, passSymbol: GRADE[g].sym, outcome: 'covered', text: `${cv.label} covers the block: ${rollText(cr)} vs DC ${cdc.total} -> ${sg(cm)}: ball stays alive (${GRADE[g].sym}).` });
          return { next: T.idx, pass: { grade: g, far: false, by: cv.id, kind: 'cover' } };
        }
        this.ev({ type: 'cover', team: T.idx, player: cv.id, roll: cr, vs: cdc, margin: cm, outcome: 'not_covered', text: `${cv.label} cannot cover: ${rollText(cr)} vs DC ${cdc.total} -> ${sg(cm)}. Point ${D.name}.` });
        for (const b of buckets) b.blocked++;
        att.box.blocked++;
        tb.blocked++;
        lead.box.stuffs++;
        lead.box.points++;
        D.box.stuffs++;
        return { winner: D.idx, reason: 'stuff_block' };
      }
      if (bm <= B.softAt) {
        rs.contacts++;
        lead.box.blockTouches++;
        D.box.blockTouches++;
        M(heatMods, 'soft block touch', B.softHeat);
        this.ev({ ...bbase, outcome: 'soft_touch', text: `${bhead}: soft touch, slowed down for the defence.` });
      } else if (bm < B.cleanAt) {
        rs.contacts++;
        lead.box.blockTouches++;
        D.box.blockTouches++;
        M(heatMods, 'deflected', B.deflectHeat);
        this.ev({ ...bbase, outcome: 'deflection', text: `${bhead}: deflected off the block.` });
      } else this.ev({ ...bbase, outcome: 'clean', text: `${bhead}: clean past the block.` });
    }
    // --- dig
    const Dg = P.dig;
    M(heatMods, `${shot} shot`, Sh[shot].heat);
    if (shot !== 'tip' && !dump) M(heatMods, 'Power', Dg.powerWeight * (att.s.Power - 2.5));
    if (n === 0) M(heatMods, 'open net', Dg.openNet);
    if (!dump && shot !== 'tip' && opt.route !== 'overpass') M(heatMods, opt.tempo <= 1 ? 'quick tempo' : '2nd tempo', Dg.tempoHeat[opt.tempo] || 0);
    if (transition) M(heatMods, 'transition swing', P.transition.heat);
    if (rs.crossings > Dg.rallyHeatFrom) M(heatMods, 'long rally', (rs.crossings - Dg.rallyHeatFrom) * Dg.rallyHeatPer);
    let heat = roll.total;
    for (const h of heatMods) heat += h.value;
    const hv = { dice: roll.dice, kept: roll.kept, stat: roll.stat, statValue: roll.statValue, mods: [...roll.mods, ...heatMods], total: r2(heat) };
    // digger
    const W = Dg.weights, cands = [], ws = [];
    for (const pr of D.back) { cands.push(pr); ws.push(W[pr.pos] ?? 1); }
    for (const pr of D.front) if (!blockers.includes(pr)) { cands.push(pr); ws.push(shot === 'tip' || dump ? W.frontOffTip : W.frontOff); }
    const dg = this.pick(cands, ws);
    const dmods = [];
    M(dmods, 'dig base', Dg.base);
    M(dmods, 'Speed', Dg.speedWeight * (dg.s.Speed - 2.5));
    M(dmods, 'hustle', tv(dg, AB, 'hustle', 'digByTier'));
    if ((shot === 'power' || shot === 'angle') && dg.ab['form-reading']) M(dmods, 'form-reading', AB['form-reading'].dig);
    if (n && shot !== 'tip') M(dmods, 'block channels the hit', Dg.channel[n] || 0);
    if (!dump && att.flex?.has('spin')) M(dmods, 'spin', AB.flexibility.spin);
    if (this.aura(att, 'spike')) M(dmods, 'aura', AB.aura.penalty);
    M(dmods, 'antagonize', this.antag(dg, att, 'Dig'));
    const dr = this.check(dg, 'Dig', dg.s.Dig, dmods);
    dg.load += P.fatigue.load.dig;
    const dm = r2(hv.total - dr.total);
    const Bd = Dg.bands;
    const dbase = { type: 'dig', team: D.idx, player: dg.id, roll: dr, vs: hv, margin: r2(-dm) };
    const dhead = `${dg.label} digs: ${rollText(dr)} vs heat ${hv.total} -> attack margin ${sg(dm)}`;
    if (dm >= Bd.kill) {
      this.ev({ ...dbase, passGrade: -1, passSymbol: '=', outcome: 'kill', text: `${dhead}: KILL for ${att.label}.` });
      return kill('kill');
    }
    rs.contacts++;
    tb.continues++;
    if (dm >= Bd.over) {
      rs.crossings++;
      this.ev({ ...dbase, passGrade: 0, passSymbol: '/', outcome: 'overdig', text: `${dhead}: dug straight back over - free ball for ${T.name}.` });
      return { next: T.idx, pass: { grade: 4, far: false, by: null, kind: 'free' } };
    }
    let grade, far = false;
    if (dm >= Bd.poor) { grade = 1; far = dm >= Bd.poorFar; }
    else if (dm >= Bd.medium) grade = 2;
    else if (dm >= Bd.good) grade = 3;
    else grade = 4;
    dg.box.digs++;
    D.box.digs++;
    const G = GRADE[grade];
    this.ev({ ...dbase, passGrade: grade, passSymbol: G.sym, passName: G.name, far, outcome: G.name, text: `${dhead}: dug, ${G.name} (${G.sym})${far ? ', far off the net' : ''}.` });
    return { next: D.idx, pass: { grade, far, by: dg.id, kind: 'dig' } };
  }

  // ---------------------------------------------------------------- box score
  finalize(sets) {
    const pct = (a, b) => (b ? r2((100 * a) / b) : null);
    const teams = this.teams.map(t => {
      const b = t.box;
      const players = [];
      for (const pr of t.players.values()) {
        const l = pr.box;
        players.push({ id: pr.id, name: pr.p.name, number: pr.p.number, position: pr.pos, ...l,
          hittingEff: l.att ? r2((l.kills - l.attErrors - l.blocked) / l.att) : null, fatigueLoad: r2(pr.load) });
      }
      const derived = {
        sideoutPct: pct(b.so, b.soOpp),
        firstBallSideoutPct: pct(b.fbKill, b.fbOpp),
        firstBallSideoutInclServeErrorsPct: pct(b.fbsoIncl, b.soOpp),
        killPct: pct(b.kills, b.att),
        hittingEff: b.att ? r2((b.kills - b.attErrors - b.blocked) / b.att) : null,
        killPctByGrade: Object.fromEntries(Object.entries(b.killByGrade).map(([k, v]) => [k, pct(v.kills, v.att)])),
        killPctByBlockers: Object.fromEntries(Object.entries(b.killByBlockers).map(([k, v]) => [k, pct(v.kills, v.att)])),
        avgLiveOptions: b.optionsN ? r2(b.optionsSum / b.optionsN) : null,
        avgLiveRoutes: b.optionsN ? r2(b.routesSum / b.optionsN) : null,
      };
      return { id: t.def.id, name: t.name, totals: b, derived, players };
    });
    const mb = this.mbox;
    return { teams, match: { ...mb, avgContacts: mb.rallies ? r2(mb.contacts / mb.rallies) : null, avgNetCrossings: mb.rallies ? r2(mb.netCrossings / mb.rallies) : null } };
  }
}
