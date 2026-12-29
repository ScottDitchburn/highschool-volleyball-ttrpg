// Plan variation lab: the user's school on one fixed plan set against the nine other schools, which
// play (i) fixed house plans, (ii) plans mixed per set, (iii) mixed plus reacting to a lost set.
// First every one of the 81 user plan sets is screened against fixed house plans; the best, the
// median and the user's own house plans are then measured under all three conditions on fresh seeds.
// node plan-variation.mjs [screenN] [n]   (matches per pairing)  -> out/rps/variation.json
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { simulateMatch } from '../engine/engine.mjs';

const here = new URL('.', import.meta.url);
const schools = JSON.parse(fs.readFileSync(new URL('../builder/out/schools.json', here), 'utf8')).schools;
const user = schools.find(s => s.isUser), others = schools.filter(s => !s.isUser);
const CONDS = { fixed: { vary: false }, mix: { vary: true, reactChance: 0 }, react: { vary: true } };

function run({ plans, cond, n, tag }) {
  const params = { plans: { ai: CONDS[cond] } };
  let w = 0;
  const per = others.map((o, i) => {
    let wi = 0;
    for (let k = 0; k < n; k++) {
      const a = { ...user.team, tactics: plans }, b = { ...o.team, ai: true };
      if (simulateMatch(a, b, { seed: `pv-${tag}-${i}-${k}`, bestOf: 3, log: false, params }).result.winner === 0) wi++;
    }
    w += wi;
    return +(100 * wi / n).toFixed(1);
  });
  return { win: +(100 * w / (n * others.length)).toFixed(2), per };
}

if (!isMainThread) {
  parentPort.on('message', task => parentPort.postMessage({ id: task.id, ...run(task) }));
} else {
  const screenN = Number(process.argv[2] || 150), n = Number(process.argv[3] || 600);
  const pool = Array.from({ length: Math.max(1, os.cpus().length - 1) }, () => new Worker(new URL(import.meta.url)));
  const runAll = tasks => new Promise(resolve => {
    const out = new Array(tasks.length);
    let next = 0, done = 0;
    const feed = w => { if (next < tasks.length) { const id = next++; w.postMessage({ id, ...tasks[id] }); } };
    for (const w of pool) {
      w.removeAllListeners('message');
      w.on('message', r => { out[r.id] = r; done++; if (done === tasks.length) resolve(out); else feed(w); });
      feed(w);
    }
  });
  const K = { offencePlan: ['quick', 'wide', 'combo'], blockPlan: ['commit', 'spread', 'bunch'], servePlan: ['power', 'short', 'target'], receivePlan: ['deep', 'forward', 'shield'] };
  const sets = [];
  for (const o of K.offencePlan) for (const b of K.blockPlan) for (const s of K.servePlan) for (const r of K.receivePlan) sets.push({ offencePlan: o, blockPlan: b, servePlan: s, receivePlan: r });
  const name = p => `${p.offencePlan}/${p.blockPlan}/${p.servePlan}/${p.receivePlan}`;

  const screen = (await runAll(sets.map(plans => ({ plans, cond: 'fixed', n: screenN, tag: 'screen' })))).map((r, i) => ({ plans: sets[i], win: r.win })).sort((a, b) => b.win - a.win);
  console.log(`screen: ${sets.length} user plan sets vs fixed house plans, ${screenN} matches per pairing`);
  for (const r of screen) console.log(`  ${name(r.plans).padEnd(28)} ${r.win.toFixed(1)}%`);

  const house = { offencePlan: user.team.tactics.offencePlan, blockPlan: user.team.tactics.blockPlan, servePlan: user.team.tactics.servePlan, receivePlan: user.team.tactics.receivePlan };
  const picks = [['best fixed plan set', screen[0]], ['middling plan set (median)', screen[Math.floor(screen.length / 2)]], ["the user school's house plans", screen.find(r => name(r.plans) === name(house))]];
  const tasks = picks.flatMap(([, r]) => Object.keys(CONDS).map(cond => ({ plans: r.plans, cond, n, tag: 'm' })));
  const res = await runAll(tasks);
  const rows = picks.map(([label, r], i) => {
    const [fixed, mix, react] = res.slice(3 * i, 3 * i + 3);
    return { label, plans: r.plans, screenWin: r.win, fixed: fixed.win, mix: mix.win, react: react.win, perSchool: others.map((o, j) => ({ name: o.name, archetype: o.archetype, fixed: fixed.per[j], mix: mix.per[j], react: react.per[j] })) };
  });
  console.log(`\nuser win % on one fixed plan set, ${n} matches per pairing (${n * others.length} per cell), fresh seeds`);
  console.log(`${''.padEnd(32)}${'plans'.padEnd(28)}${'fixed'.padStart(8)}${'mix'.padStart(8)}${'react'.padStart(8)}`);
  for (const r of rows) console.log(`${r.label.padEnd(32)}${name(r.plans).padEnd(28)}${r.fixed.toFixed(1).padStart(8)}${r.mix.toFixed(1).padStart(8)}${r.react.toFixed(1).padStart(8)}`);
  fs.mkdirSync(new URL('./out/rps/', here), { recursive: true });
  fs.writeFileSync(new URL('./out/rps/variation.json', here), JSON.stringify({ screenN, n, schools: others.length, screen, rows }, null, 1));
  for (const w of pool) await w.terminate();
}
