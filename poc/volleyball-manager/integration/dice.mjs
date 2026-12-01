// Historical lab: this trial led to a decision made on the first (2d12-scale) engine, so it runs
// against the frozen copy in engine/legacy-2d12scale/. Its parameter values are in that engine's units.
// Dice-size comparison: keep-highest 2dN + 1 x stat for several N, against the tuned 2d12 + 0.5 x stat.
// Bands and flat modifiers are assumed to be rescaled in proportion to each die's spread, so the
// only things that change are how much a stat point is worth against the dice, and granularity.
import fs from 'node:fs';
import { simulateMatch } from '../engine/legacy-2d12scale/engine.mjs';
import { runBatch, mirror, scorecard } from '../engine/legacy-2d12scale/montecarlo.mjs';

const here = new URL('.', import.meta.url);
const schools = JSON.parse(fs.readFileSync(new URL('../builder/out/schools.json', here), 'utf8')).schools;
const n = Number(process.argv[2] || 2000);
const perPairing = Number(process.argv[3] || 40);

const khStats = N => {
  const mean = ((N + 1) * (4 * N - 1)) / (6 * N);
  return { mean, sd: Math.sqrt(((N + 1) * (3 * N * N + N - 1)) / (6 * N) - mean * mean) };
};
const SD12 = khStats(12).sd;
const configs = [
  { label: '2d12 x0.5 (tuned)', sides: 12, statWeight: 0.5 },
  ...[6, 8, 10, 12, 16, 20, 24].map(N => ({ label: `2d${N} x1`, sides: N, statWeight: 1 })),
];
const aceBoost = (stat, delta) => a => {
  const ws = a.lineup.rotation.map(id => a.players.find(p => p.id === id)).filter(p => p.position === 'WS');
  const ace = ws.sort((x, y) => y.stats.Spike - x.stats.Spike)[0];
  ace.stats[stat] = Math.min(4, ace.stats[stat] + delta);
};

const rows = [];
for (const c of configs) {
  const { mean, sd } = khStats(c.sides);
  const params = { K: +(c.statWeight * SD12 / sd).toFixed(4), dice: { model: 'kh2dN', sides: c.sides } };
  const even = runBatch({ n, teams: mirror(), params, seed: 'dice-even' });
  const card = scorecard(even.all);
  const p25 = runBatch({ n, teams: mirror(0.25), params, seed: 'dice-25' });
  const p50 = runBatch({ n, teams: mirror(0.5), params, seed: 'dice-50' });
  const ace = runBatch({ n, teams: mirror(0, aceBoost('Spike', 1)), params, seed: 'dice-ace' });
  const rec = schools.map(s => ({ name: s.name, w: 0, g: 0 }));
  for (let i = 0; i < schools.length; i++) for (let j = i + 1; j < schools.length; j++) for (let k = 0; k < perPairing; k++) {
    const m = simulateMatch(schools[i].team, schools[j].team, { seed: `dl-${i}-${j}-${k}`, bestOf: 3, params, log: false });
    rec[m.result.winner === 0 ? i : j].w++; rec[i].g++; rec[j].g++;
  }
  const lg = rec.map(r => ({ name: r.name, winPct: +(100 * r.w / r.g).toFixed(1) })).sort((a, b) => b.winPct - a.winPct);
  const row = {
    label: c.label, sides: c.sides, dieMean: +mean.toFixed(2), dieSd: +sd.toFixed(2), statPointInSd: +(c.statWeight / sd).toFixed(3),
    win25: p25.winPctA, win50: p50.winPctA, aceSpikePlus1: ace.winPctA,
    targetsHit: card.filter(x => x.ok).length, targets: card.length, misses: card.filter(x => !x.ok).map(x => `${x.name} ${x.value}`),
    sideout: even.all.sideoutPct, acePct: even.all.serve.acePct, serveErr: even.all.serve.errorPct, killPct: even.all.attack.killPct,
    leagueTop: lg[0], leagueBottom: lg[lg.length - 1], leagueUser: lg.find(r => r.name === schools.find(s => s.isUser).name), league: lg,
    lowRollChance: [1, 2, 3, 4, 5].map(t => +(100 * Math.min(1, t / c.sides) ** 2).toFixed(1)),
  };
  rows.push(row);
  console.log(`${c.label.padEnd(18)} stat pt = ${row.statPointInSd} sd | +0.25: ${row.win25}%  +0.5: ${row.win50}%  ace +1 Spike: ${row.aceSpikePlus1}% | targets ${row.targetsHit}/${row.targets} | SO ${row.sideout} ace ${row.acePct} err ${row.serveErr} kill ${row.killPct} | league ${lg[0].winPct} .. ${lg[lg.length - 1].winPct} (user ${row.leagueUser.winPct})`);
}
fs.mkdirSync(new URL('./out/', here), { recursive: true });
fs.writeFileSync(new URL('./out/dice.json', here), JSON.stringify({ matchesPerCell: n, perPairing, rows }, null, 1));
