// Rock-paper-scissors tactics lab. Team A picks the attacking-side plan, mirrored team B picks the
// answering plan; each cell is team A's match win rate.
// node rps.mjs <label> [n] [paramsJson] [families]
import fs from 'node:fs';
import { runBatch, mirror } from '../engine/montecarlo.mjs';
import { applyArchetype } from '../engine/teamgen.mjs';

const here = new URL('.', import.meta.url);
const label = process.argv[2] || 'base';
const n = Number(process.argv[3] || 2000);
const params = process.argv[4] ? { plans: JSON.parse(process.argv[4]) } : {};
const only = process.argv[5] ? process.argv[5].split(',') : null;

const cl = x => Math.max(0.25, Math.min(4.75, x));
const starters = t => [...t.lineup.rotation, t.lineup.libero].map(id => t.players.find(p => p.id === id));
const bump = (t, pick, stat, d) => { for (const p of starters(t)) if (pick(p)) p.stats[stat] = cl(p.stats[stat] + d); };
const combo = (a, b) => { applyArchetype(a, 'full-combo'); applyArchetype(b, 'full-combo'); };

const FAMILIES = {
  offenceVsBlock: {
    mine: ['offencePlan', ['quick', 'wide', 'combo']],
    theirs: ['blockPlan', ['commit', 'spread', 'bunch']],
    contexts: {
      'typical squads': () => {},
      'both squads run every route': combo,
      'A has strong middles': (a, b) => { combo(a, b); bump(a, p => p.position === 'MB', 'Spike', 0.75); },
      'A has strong wings': (a, b) => { combo(a, b); bump(a, p => p.position === 'WS' || p.position === 'OP', 'Spike', 0.5); },
    },
  },
  serveVsReceive: {
    mine: ['servePlan', ['power', 'short', 'target']],
    theirs: ['receivePlan', ['deep', 'forward', 'shield']],
    contexts: {
      'typical squads': () => {},
      'A has strong servers': a => bump(a, () => true, 'Serve', 0.75),
      'B has one weak passer': (a, b) => { const w = starters(b).filter(p => p.position === 'WS')[1]; w.stats.Pass = cl(w.stats.Pass - 1); },
      'B has a slightly weak passer': (a, b) => { const w = starters(b).filter(p => p.position === 'WS')[1]; w.stats.Pass = cl(w.stats.Pass - 0.5); },
      'B has a liability passer': (a, b) => { const w = starters(b).filter(p => p.position === 'WS')[1]; w.stats.Pass = cl(w.stats.Pass - 1.5); },
    },
  },
};

const out = { label, n, params, results: {} };
for (const [fam, def] of Object.entries(FAMILIES)) {
  if (only && !only.includes(fam)) continue;
  const [mk, mine] = def.mine, [tk, theirs] = def.theirs;
  out.results[fam] = {};
  for (const [ctx, apply] of Object.entries(def.contexts)) {
    console.log(`\n== ${fam} [${label}] ${ctx} ==\n${''.padEnd(10)}${theirs.map(t => t.padStart(9)).join('')}${'row avg'.padStart(10)}`);
    const grid = {};
    for (const m of mine) {
      grid[m] = {};
      for (const t of theirs) grid[m][t] = runBatch({ n, teams: mirror(0, (a, b) => { apply(a, b); a.tactics[mk] = m; b.tactics[tk] = t; }), params, seed: 'rps-' + fam }).winPctA;
      const vals = theirs.map(t => grid[m][t]);
      console.log(`${m.padEnd(10)}${vals.map(v => (v.toFixed(1) + '%').padStart(9)).join('')}${((vals.reduce((x, y) => x + y, 0) / 3).toFixed(1) + '%').padStart(10)}`);
    }
    console.log(`${'col avg'.padEnd(10)}${theirs.map(t => ((mine.reduce((s, m) => s + grid[m][t], 0) / 3).toFixed(1) + '%').padStart(9)).join('')}`);
    out.results[fam][ctx] = grid;
  }
}
fs.mkdirSync(new URL('./out/rps/', here), { recursive: true });
fs.writeFileSync(new URL(`./out/rps/${label}.json`, here), JSON.stringify(out, null, 1));
