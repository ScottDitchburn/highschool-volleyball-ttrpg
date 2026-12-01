import { autoBuild } from '../autoBuild';
import { POSITIONS } from '../types';

const n = Number(process.argv[2] ?? 40);
const configs = [
  { width: 40, candidates: 6, refine: true, refineWidth: 16, refineLoss: 3 },
  { width: 24, candidates: 4, refine: true, refineWidth: 8, refineLoss: 1.5 },
  { width: 24, candidates: 4, refine: true, refineWidth: 4, refineLoss: 1.5 },
  { width: 24, candidates: 4, refine: true, refineWidth: 4, refineLoss: 1.0 },
  { width: 24, candidates: 4, refine: true, refineWidth: 3, refineLoss: 0.75 },
  { width: 24, candidates: 4, refine: true, refineWidth: 2, refineLoss: 0.75 },
  { width: 24, candidates: 4, refine: false },
  { width: 8, candidates: 2, refine: false },
];
const seeds = Array.from({ length: n }, (_, i) => `bench-${i}`);
for (const pos of POSITIONS) autoBuild('warm', pos);
const ref: number[] = [];
for (const tuning of configs) {
  const t0 = performance.now();
  let sum = 0;
  let k = 0;
  let worse = 0;
  let maxGap = 0;
  for (const seed of seeds) {
    for (const pos of POSITIONS) {
      const b = autoBuild(seed, pos, { tuning, styleJitter: 0 });
      sum += b.objective;
      if (ref.length <= k) ref.push(b.objective);
      else {
        const gap = ref[k] - b.objective;
        if (gap > 1e-6) worse++;
        maxGap = Math.max(maxGap, gap);
      }
      k++;
    }
  }
  const ms = (performance.now() - t0) / k;
  console.log(JSON.stringify(tuning), 'mean obj', (sum / k).toFixed(4), 'ms/build', ms.toFixed(1), 'worse than ref', worse, '/', k, 'max gap', maxGap.toFixed(2));
}
