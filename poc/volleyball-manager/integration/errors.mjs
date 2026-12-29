// Historical lab: this trial led to a decision made on the first (2d12-scale) engine, so it runs
// against the frozen copy in engine/legacy-2d12scale/. Its parameter values are in that engine's units.
// Fault / error rule lab: kept die only vs die + stat vs full score.
// node errors.mjs [n]
import fs from 'node:fs';
import { runBatch, mirror, scorecard } from '../engine/legacy-2d12scale/montecarlo.mjs';

const here = new URL('.', import.meta.url);
const n = Number(process.argv[2] || 1500);
const cl = x => Math.max(0.25, Math.min(4.75, x));
const bumpAll = (stat, d) => a => { for (const p of a.players) p.stats[stat] = cl(p.stats[stat] + d); };
const run = (params, mod, perTeam, seed = 'err', m = n) => runBatch({ n: m, teams: mirror(0, mod), params, seed, perTeam });

const base = run({});
const target = { serve: base.all.serve.errorPct, attack: base.all.attack.errorPct };
const calibrate = mode => {
  const offset = { serve: 3, attack: 3 };
  for (const kind of ['serve', 'attack']) {
    let lo = -6, hi = 14;
    for (let i = 0; i < 9; i++) {
      offset[kind] = (lo + hi) / 2;
      const r = run({ errors: { mode, offset } }, undefined, false, 'cal', 600).all;
      const v = kind === 'serve' ? r.serve.errorPct : r.attack.errorPct;
      if (v > target[kind]) hi = offset[kind]; else lo = offset[kind];
    }
    offset[kind] = Math.round(((lo + hi) / 2) * 10) / 10;
  }
  return offset;
};
const out = { n, target, modes: {} };
for (const mode of ['die', 'skill', 'score']) {
  const params = mode === 'die' ? {} : { errors: { mode, offset: calibrate(mode) } };
  const r = mode === 'die' ? base : run(params);
  const sc = scorecard(r.all);
  const row = { offset: params.errors?.offset, realism: `${sc.filter(s => s.ok).length}/${sc.length}`, misses: sc.filter(s => !s.ok).map(s => `${s.name} ${s.value}`),
    serveErrorPct: r.all.serve.errorPct, acePct: r.all.serve.acePct, attackErrorPct: r.all.attack.errorPct, killPct: r.all.attack.killPct, eff: r.all.attack.eff, sideoutPct: r.all.sideoutPct,
    serveByType: r.all.serve.byType, errByBlockers: Object.fromEntries(Object.entries(r.all.attack.byBlockers).map(([k, v]) => [k, v.errPct])),
    errByTempo: Object.fromEntries(Object.entries(r.all.attack.byTempo).map(([k, v]) => [k, v.errPct])), errByPos: Object.fromEntries(Object.entries(r.all.attack.byPosition).map(([k, v]) => [k, v.errPct])),
    quickErr: r.all.attack.quick.errPct, pinErr: r.all.attack.pin.errPct, sens: {} };
  for (const [name, mod] of [['all stats +0.25', a => { for (const s of Object.keys(a.players[0].stats)) bumpAll(s, 0.25)(a); }], ['Serve +1', bumpAll('Serve', 1)], ['Serve -1', bumpAll('Serve', -1)], ['Spike +1', bumpAll('Spike', 1)], ['Spike -1', bumpAll('Spike', -1)]]) {
    const t = run(params, mod, true, 'sens');
    row.sens[name] = { winPctA: t.winPctA, serveErrA: t.teamA.serve.errorPct, aceA: t.teamA.serve.acePct, attErrA: t.teamA.attack.errorPct, killA: t.teamA.attack.killPct };
  }
  out.modes[mode] = row;
  console.log('\n== ' + mode + ' ==', JSON.stringify(row.offset || {}), 'realism', row.realism);
  console.log(' misses:', row.misses.join(' | '));
  console.log(` serve err ${row.serveErrorPct} ace ${row.acePct} | attack err ${row.attackErrorPct} kill ${row.killPct} eff ${row.eff} | sideout ${row.sideoutPct}`);
  console.log(' serve by type', JSON.stringify(Object.fromEntries(Object.entries(row.serveByType).map(([k, v]) => [k, v.errorPct]))), '| err by blockers', JSON.stringify(row.errByBlockers), '| quick/pin', row.quickErr, row.pinErr, '| by pos', JSON.stringify(row.errByPos));
  for (const [k, v] of Object.entries(row.sens)) console.log(`  ${k.padEnd(16)} win ${v.winPctA}%  serve err ${v.serveErrA} ace ${v.aceA}  attack err ${v.attErrA} kill ${v.killA}`);
}
fs.writeFileSync(new URL('./out/errors.json', here), JSON.stringify(out, null, 1));
