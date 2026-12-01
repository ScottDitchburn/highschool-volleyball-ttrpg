import { autoBuild, rollSeed } from '../autoBuild';
import { POSITIONS } from '../types';

const seeds = process.argv.slice(2).length ? process.argv.slice(2) : ['alpha', 'bravo', 'charlie'];
for (const seed of seeds) {
  const r = rollSeed(seed);
  console.log(`\n=== ${seed}: phys ${r.physical} chips ${r.chips.join(' ')} year ${r.year} AP ${r.apTotal}${r.leftHanded ? ' LEFTY' : ''}`);
  for (const pos of POSITIONS) {
    const t0 = performance.now();
    const b = autoBuild(seed, pos);
    const ms = performance.now() - t0;
    console.log(`-- ${pos} fit ${b.fit.toFixed(2)} (obj ${b.objective}) AP ${b.apSpent}/${b.apTotal} ${ms.toFixed(0)}ms`);
    console.log('   ', JSON.stringify(b.sim.stats), b.sim.heightCm, b.sim.spikeReachCm, b.sim.blockReachCm);
    console.log('   ', JSON.stringify(b.sim.abilities));
    for (const line of b.rationale) console.log('    *', line);
  }
}
