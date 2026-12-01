// Historical lab: this trial led to a decision made on the first (2d12-scale) engine, so it runs
// against the frozen copy in engine/legacy-2d12scale/. Its parameter values are in that engine's units.
// Height vs tempo trial. Every player in a position group gets two 3d10 rolls; team A puts the
// higher roll on Height ("tall"), the mirrored team B puts it on Vertical ("leaper"). Everything
// else is identical, so team A's win rate is the value of being tall in that position.
import fs from 'node:fs';
import { runBatch, mirror, scorecard } from '../engine/legacy-2d12scale/montecarlo.mjs';
import { makeRng } from '../engine/legacy-2d12scale/rng.mjs';

const here = new URL('.', import.meta.url);
const n = Number(process.argv[2] || 3000);
const khSd = N => { const m = ((N + 1) * (4 * N - 1)) / (6 * N); return Math.sqrt(((N + 1) * (3 * N * N + N - 1)) / (6 * N) - m * m); };
const BASE = { K: +(khSd(12) / khSd(20)).toFixed(4), dice: { model: 'kh2dN', sides: 20 } };

const mod = h => (h <= 9 ? 10 - h : h <= 13 ? 0 : 13 - h);
const phys = (hRoll, vRoll) => {
  const heightCm = 148 + 2 * hRoll, vert = 39 + 3 * Math.max(3, Math.min(30, vRoll + mod(hRoll)));
  return { heightCm, spikeReachCm: Math.round(1.3 * heightCm + vert), blockReachCm: Math.round(1.3 * heightCm + 0.85 * vert) };
};
const split = pos => (a, b, i) => {
  const rng = makeRng(`phys:${pos}:${i}`);
  const d = () => 3 + Math.floor(rng() * 10) + Math.floor(rng() * 10) + Math.floor(rng() * 10);
  a.players.forEach((p, k) => {
    if (p.position !== pos) return;
    const x = d(), y = d(), hi = Math.max(x, y), lo = Math.min(x, y);
    Object.assign(p, phys(hi, lo));
    Object.assign(b.players[k], phys(lo, hi));
  });
};

const A = { blockJump: { 0: 0.4, 1: 0.6, 2: 0.9, 3: 1 } };
const B = { ...A, attackJump: { 0: 0.6, 1: 0.75, 2: 1, 3: 1 } };
const N = { blockJump: { 0: 0.3, 1: 0.45, 2: 0.8, 3: 1 }, attackJump: { 0: 0.35, 1: 0.5, 2: 1, 3: 1 }, helpJump: 0.5 };
const variants = [
  ['0 off (reach only)', {}],
  ['Q quick package (jump, reach x2, flat, read)', { ...N, quickReachScale: 2, wallPer10cm: 0.75, readPer10cm: 0.75 }],
  ['T closing bonus 0.75 only', { closePer10cm: 0.75 }],
  ['U closing bonus 1.25 only', { closePer10cm: 1.25 }],
  ['V Q + closing 0.75', { ...N, quickReachScale: 2, wallPer10cm: 0.75, readPer10cm: 0.75, closePer10cm: 0.75 }],
  ['W Q + closing 1.25', { ...N, quickReachScale: 2, wallPer10cm: 0.75, readPer10cm: 0.75, closePer10cm: 1.25 }],
  ['X W, closing fast sets only', { ...N, quickReachScale: 2, wallPer10cm: 0.75, readPer10cm: 0.75, closePer10cm: 1.25, closeHighBall: 0 }],
];

const rows = [];
for (const [label, height] of variants) {
  const params = { ...BASE, height };
  const row = { label, height };
  for (const pos of ['MB', 'WS', 'OP', 'S']) row['tall' + pos] = runBatch({ n, teams: mirror(0, split(pos)), params, seed: 'ht-' + pos }).winPctA;
  const even = runBatch({ n, teams: mirror(), params, seed: 'ht-even' });
  const card = scorecard(even.all);
  row.targetsHit = card.filter(x => x.ok).length;
  row.misses = card.filter(x => !x.ok).map(x => `${x.name} ${x.value}`);
  row.quickKill = even.all.attack.quick.killPct;
  row.quickBlocked = even.all.attack.quick.blockedPct;
  row.killPct = even.all.attack.killPct;
  rows.push(row);
  console.log(`${label.padEnd(38)} tall wins: MB ${row.tallMB}%  WS ${row.tallWS}%  OP ${row.tallOP}%  S ${row.tallS}% | targets ${row.targetsHit}/45 | quick kill ${row.quickKill} stuffed ${row.quickBlocked} | kill ${row.killPct}`);
}
fs.writeFileSync(new URL('./out/height.json', here), JSON.stringify({ matchesPerCell: n, base: BASE, rows }, null, 1));
