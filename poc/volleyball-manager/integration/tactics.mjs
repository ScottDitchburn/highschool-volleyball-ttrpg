// Historical lab: this trial led to a decision made on the first (2d12-scale) engine, so it runs
// against the frozen copy in engine/legacy-2d12scale/. Its parameter values are in that engine's units.
// Tactics lab. For each tactic family, team A tries every option in several match-ups against a
// mirrored team B. A tactic is a real choice when different options win in different match-ups.
// node tactics.mjs <paramSet> [n] [families]
import fs from 'node:fs';
import { runBatch, mirror } from '../engine/legacy-2d12scale/montecarlo.mjs';
import { applyArchetype } from '../engine/legacy-2d12scale/teamgen.mjs';

const here = new URL('.', import.meta.url);
const setName = process.argv[2] || 'current';
const n = Number(process.argv[3] || 2500);
const only = process.argv[4] ? process.argv[4].split(',') : null;

const PARAM_SETS = {
  current: {},
  // block schemes: bigger pay-off, smaller cost
  blockA: { read: { scheme: { commit: { hit: 4.5, miss: -1 }, stack: { hit: 3, miss: -1 } } } },
  blockB: { read: { scheme: { commit: { hit: 6, miss: -1 }, stack: { hit: 4, miss: -1 } } } },
  blockC: { read: { scheme: { commit: { hit: 6, miss: -0.5 }, stack: { hit: 4, miss: -0.5 } } } },
  // tempo: fast offence is harder to read, high offence easier to read but easier to set
  tempoA: { deception: { tactic: { fast: 1.5, balanced: 0, high: -1.5 } } },
  tempoB: { deception: { tactic: { fast: 2.5, balanced: 0, high: -2.5 } } },
  tempoC: { deception: { tactic: { fast: 3.5, balanced: 0, high: -3 } }, set: { tempoTactic: { fast: 1, balanced: 0, high: -0.5 } } },
  blockD: { read: { scheme: { commit: { hit: 6, miss: -0.5 }, stack: { hit: 4, miss: -2 } } } },
  blockE: { read: { scheme: { commit: { hit: 7, miss: -0.5 }, stack: { hit: 4, miss: -2.5 } } } },
  blockF: { read: { scheme: { commit: { hit: 8, miss: -1 }, stack: { hit: 5, miss: -3 } } } },
  // tempo, conditional on the pass: fast pays off on good passes and costs on bad ones
  tempoD: { deception: { tactic: { fast: 0, balanced: 0, high: -1 }, tacticByGrade: { fast: { 4: 3, 3: 3 } } }, set: { tempoTacticByGrade: { fast: { 2: 1.5, 1: 1.5 } } } },
  tempoE: { deception: { tactic: { fast: 0, balanced: 0, high: -0.75 }, tacticByGrade: { fast: { 4: 2.5, 3: 2 } } }, set: { tempoTacticByGrade: { fast: { 2: 2.5, 1: 2.5 } } } },
  tempoF: { deception: { tactic: { fast: 0, balanced: 0, high: -0.5 }, tacticByGrade: { fast: { 4: 3, 3: 2 } } }, set: { tempoTacticByGrade: { fast: { 2: 3.5, 1: 3.5 } } } },
  tempoG: { deception: { tactic: { fast: 0, balanced: 0, high: -1 }, tacticByGrade: { fast: { 4: 3, 3: 2.5 } } }, set: { tempoTacticByGrade: { fast: { 2: 0.5, 1: 0.5 } } } },
  tempoH: { deception: { tactic: { fast: 0, balanced: 0, high: -1 }, tacticByGrade: { fast: { 4: 2.5, 3: 2, 2: -1, 1: -1 } } }, set: { tempoTacticByGrade: { high: { 2: -1, 1: -1 } } } },
  tempoI: { deception: { tactic: { fast: 0, balanced: 0, high: -1.5 }, tacticByGrade: { fast: { 4: 2, 3: 1.5, 2: -1.5, 1: -1.5 } } }, set: { tempoTacticByGrade: { high: { 2: -1.5, 1: -1.5 } } } },
  targetD: { serve: { targetFault: { ace: 0.5 } }, attack: { firstContact: -0.6 } },
  targetE: { serve: { targetFault: { ace: 0.35 } }, attack: { firstContact: -0.5 } },
  // serve target: seam serving is riskier; a hitter who passes first hits worse
  targetA: { serve: { targetFault: { ace: 1 } } },
  targetB: { serve: { targetFault: { ace: 1 } }, attack: { firstContact: -1 } },
  targetC: { serve: { targetFault: { ace: 1 }, seamPenalty: -1 }, attack: { firstContact: -1.5 } },
  // serve risk: wider gap between safe and aggressive
  riskA: { serve: { risk: { safe: { power: -0.6, fault: -1 }, normal: { power: 0, fault: 0 }, aggressive: { power: 1, fault: 2 } } } },
  riskB: { serve: { risk: { safe: { power: -1, fault: -2 }, normal: { power: 0, fault: 0 }, aggressive: { power: 1.25, fault: 2 } } } },
};
if (!PARAM_SETS[setName]) throw new Error('unknown param set ' + setName);
const params = { ...PARAM_SETS[setName], plans: { enabled: false } }; // this lab is about the old dials

const cl = x => Math.max(0.25, Math.min(4.75, x));
const starters = t => [...t.lineup.rotation, t.lineup.libero].map(id => t.players.find(p => p.id === id));
const bump = (t, pick, stat, d) => { for (const p of starters(t)) if (pick(p)) p.stats[stat] = cl(p.stats[stat] + d); };
const isRec = p => p.position === 'WS' || p.position === 'Li';
const isAtt = p => p.position === 'WS' || p.position === 'OP' || p.position === 'MB';
const bestWs = t => starters(t).filter(p => p.position === 'WS').sort((x, y) => y.stats.Spike - x.stats.Spike)[0];
const oneAce = t => { const ace = bestWs(t); bump(t, isAtt, 'Spike', -0.25); ace.stats.Spike = cl(ace.stats.Spike + 1); ace.stats.Power = cl(ace.stats.Power + 0.5); };

const FAMILIES = {
  blockScheme: {
    options: ['read', 'commit', 'stack'],
    contexts: {
      'opp quick-heavy': (a, b) => applyArchetype(b, 'quick-heavy'),
      'opp pin-heavy': (a, b) => applyArchetype(b, 'pin-heavy'),
      'opp one big ace': (a, b) => oneAce(b),
      'opp full combination': (a, b) => applyArchetype(b, 'full-combo'),
    },
  },
  tempo: {
    options: ['fast', 'balanced', 'high'],
    contexts: {
      'even': () => {},
      'own passing strong': a => bump(a, isRec, 'Pass', 0.75),
      'own passing weak': a => bump(a, isRec, 'Pass', -0.75),
      'own setter strong': a => bump(a, p => p.position === 'S', 'Set', 0.75),
      'own setter weak': a => bump(a, p => p.position === 'S', 'Set', -0.75),
      'opp block strong': (a, b) => bump(b, p => p.position !== 'Li', 'Block', 0.75),
      'opp middles sharp (IQ/Speed)': (a, b) => { bump(b, p => p.position === 'MB', 'IQ', 0.75); bump(b, p => p.position === 'MB', 'Speed', 0.75); },
      'own one big ace': a => oneAce(a),
    },
  },
  serveTarget: {
    options: ['weakest', 'ace', 'zone'],
    contexts: {
      'even passers': () => {},
      'opp has one weak passer': (a, b) => { const w = starters(b).filter(p => p.position === 'WS')[1]; w.stats.Pass = cl(w.stats.Pass - 1); },
      'opp one big ace': (a, b) => oneAce(b),
      'own servers strong': a => bump(a, () => true, 'Serve', 0.75),
    },
  },
  serveRisk: {
    options: ['safe', 'normal', 'aggressive'],
    contexts: {
      'even': () => {},
      'opp passes well': (a, b) => bump(b, isRec, 'Pass', 0.75),
      'opp passes badly': (a, b) => bump(b, isRec, 'Pass', -0.75),
      'own servers strong': a => bump(a, () => true, 'Serve', 0.75),
      'own servers weak': a => bump(a, () => true, 'Serve', -0.75),
      'opp attack strong': (a, b) => bump(b, isAtt, 'Spike', 0.5),
      'own block and defence strong': a => { bump(a, () => true, 'Block', 0.5); bump(a, () => true, 'Dig', 0.5); },
    },
  },
};

fs.mkdirSync(new URL('./out/tactics/', here), { recursive: true });
const outPath = new URL(`./out/tactics/${setName}.json`, here);
const all = { [setName]: {} };
for (const [fam, def] of Object.entries(FAMILIES)) {
  if (only && !only.includes(fam)) continue;
  console.log(`\n== ${fam} [${setName}] ==`);
  const res = {};
  for (const [ctx, apply] of Object.entries(def.contexts)) {
    const row = {};
    for (const opt of def.options) {
      row[opt] = runBatch({ n, teams: mirror(0, (a, b) => { apply(a, b); a.tactics[fam] = opt; }), params, seed: 'tac-' + fam }).winPctA;
    }
    const vals = def.options.map(o => row[o]);
    const best = def.options[vals.indexOf(Math.max(...vals))];
    res[ctx] = { ...row, best, spread: +(Math.max(...vals) - Math.min(...vals)).toFixed(1) };
    console.log(`  ${ctx.padEnd(30)} ${def.options.map(o => `${o} ${String(row[o]).padStart(4)}%`).join('  ')}   best: ${best} (spread ${res[ctx].spread})`);
  }
  all[setName][fam] = res;
}
fs.writeFileSync(outPath, JSON.stringify(all, null, 1));
