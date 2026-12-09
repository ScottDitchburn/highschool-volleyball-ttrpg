// Coordinate search over engine parameters against the realism targets.
// node autotune.mjs [matches per evaluation] [passes] ['{"json":"starting overrides"}']
// Moves one parameter at a time by its step (all steps are tidy d20 fractions), keeps a move only
// when the score improves, and writes the winning overrides to out/autotune.json.
import { writeFileSync } from 'node:fs';
import { runBatch, mirror, scorecard } from './montecarlo.mjs';
import { PARAMS, deepMerge } from './params.mjs';

import { readFileSync } from 'node:fs';
const n = Number(process.argv[2] || 1000), passes = Number(process.argv[3] || 3);
// 4th argument: starting overrides as JSON, or @file to read them from a file
const arg = process.argv[4];
let over = arg ? JSON.parse(arg.startsWith('@') ? readFileSync(arg.slice(1), 'utf8') : arg) : {};

// [path, step]
const KNOBS = [
  ['dig.base', 0.5], ['dig.bands.kill', 0.25], ['dig.bands.over', 0.25], ['dig.openNet', 0.5], ['dig.channel.1', 0.25], ['dig.channel.2', 0.25], ['dig.channel.3', 0.25], ['dig.bands.poor', 0.5], ['dig.bands.medium', 0.5], ['dig.bands.good', 0.5], ['dig.rallyHeatPer', 0.25], ['dig.tempoHeat.1', 0.5], ['dig.tempoHeat.2', 0.5],
  ['block.blockers.1', 0.5], ['block.blockers.2', 0.5], ['block.blockers.3', 0.5], ['block.stuffAt', 0.5], ['block.softAt', 0.5], ['block.cleanAt', 0.5], ['block.tempo.1', 0.5], ['block.tempo.2', 0.5],
  ['read.bands.1.1', 0.5], ['read.bands.2.1', 0.5], ['read.bands.2.2', 0.5], ['read.bands.3.1', 0.5], ['read.bands.3.2', 0.5],
  ['setAI.tempoValue.1', 0.2], ['setAI.tempoValue.2', 0.2],
  ['attack.errorLine.poor', 0.5], ['attack.errorLine.ok', 0.5], ['attack.errorLine.perfect', 0.5], ['attack.setQuality.poor', 0.5], ['attack.setQuality.perfect', 0.5], ['attack.poorPass', 0.25], ['transition.heat', 0.25], ['transition.errorLine', 0.25],
  ['set.baseDC', 0.5], ['set.perfectAt', 0.5], ['cover.dc', 0.5],
  ['receive.shank', 0.25], ['receive.over', 0.25], ['receive.poor', 0.25], ['receive.medium', 0.25], ['receive.good', 0.25],
  ['serve.float.faultLine', 0.5],
];

const get = (o, path) => path.split('.').reduce((x, k) => x?.[k], o);
const cur = path => get(deepMerge(PARAMS, over), path);
// Override for one value: a copy of its whole top-level section, so arrays are replaced intact.
const setPath = (path, v) => {
  const [top, ...rest] = path.split('.');
  const sec = structuredClone(cur(top));
  let o = sec;
  for (const k of rest.slice(0, -1)) o = o[k];
  o[rest[rest.length - 1]] = v;
  return { [top]: sec };
};

// 0 when every target sits in the middle 40% of its range; misses are weighted heavily.
function loss(sc) {
  let L = 0;
  for (const s of sc) {
    const w = s.hi - s.lo, pad = s.name.startsWith('middle held') ? 0 : 0.3 * w;
    const d = Math.max(0, s.lo + pad - s.value, s.value - (s.hi - pad)) / w;
    L += d * d + (s.ok ? 0 : 0.05 + Math.max(s.lo - s.value, s.value - s.hi) / w);
  }
  return L;
}
const evaluate = o => {
  const sc = scorecard(runBatch({ n, teams: mirror(), seed: 'autotune', params: o }).all);
  return { L: loss(sc), hits: sc.filter(s => s.ok).length, sc };
};

let best = evaluate(over);
console.log(`start: loss ${best.L.toFixed(4)}, ${best.hits}/${best.sc.length}`);
for (let p = 0; p < passes; p++) {
  let moved = 0;
  for (const [path, step] of KNOBS) {
    const v0 = cur(path);
    let pick = null;
    for (const dir of [1, -1]) {
      const cand = ({ ...over, ...setPath(path, Math.round((v0 + dir * step) * 100) / 100) });
      const r = evaluate(cand);
      if (r.L < best.L - 0.002 && (!pick || r.L < pick.r.L)) pick = { cand, r, dir };
    }
    // keep walking the same way while it keeps helping
    while (pick) {
      over = pick.cand; best = pick.r; moved++;
      console.log(`pass ${p + 1}  ${path} -> ${cur(path)}  loss ${best.L.toFixed(4)}  ${best.hits}/${best.sc.length}`);
      const cand = ({ ...over, ...setPath(path, Math.round((cur(path) + pick.dir * step) * 100) / 100) });
      const r = evaluate(cand);
      pick = r.L < best.L - 0.002 ? { cand, r, dir: pick.dir } : null;
    }
  }
  writeFileSync(new URL('./out/autotune.json', import.meta.url), JSON.stringify({ n, loss: best.L, hits: best.hits, overrides: over, misses: best.sc.filter(s => !s.ok).map(s => `${s.name} ${s.value}`) }, null, 1));
  console.log(`pass ${p + 1} done: ${moved} moves, loss ${best.L.toFixed(4)}, ${best.hits}/${best.sc.length}, misses: ${best.sc.filter(s => !s.ok).map(s => s.name + ' ' + s.value).join('; ')}`);
  if (!moved) break;
}
console.log(JSON.stringify(over));
