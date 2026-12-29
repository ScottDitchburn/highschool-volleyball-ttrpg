// Rock-paper-scissors check on real generated squads: the user's school vs every other school.
import fs from 'node:fs';
import { simulateMatch } from '../engine/engine.mjs';
const here = new URL('.', import.meta.url);
const schools = JSON.parse(fs.readFileSync(new URL('../builder/out/schools.json', here), 'utf8')).schools;
const n = Number(process.argv[2] || 150);
const params = process.argv[3] ? { plans: JSON.parse(process.argv[3]) } : undefined;
const user = schools.find(s => s.isUser), others = schools.filter(s => !s.isUser);
const fams = [['offencePlan', ['quick', 'wide', 'combo'], 'blockPlan', ['commit', 'spread', 'bunch']], ['servePlan', ['power', 'short', 'target'], 'receivePlan', ['deep', 'forward', 'shield']]];
const out = {};
for (const [mk, mine, tk, theirs] of fams) {
  console.log(`\n== ${mk} (user's school) vs ${tk} (all nine other schools, ${n} matches each) ==\n${''.padEnd(10)}${theirs.map(t => t.padStart(9)).join('')}`);
  out[mk] = {};
  for (const m of mine) {
    out[mk][m] = {};
    for (const t of theirs) {
      let w = 0, g = 0;
      others.forEach((o, i) => { for (let k = 0; k < n; k++) { const a = { ...user.team, tactics: { ...user.team.tactics, [mk]: m } }, b = { ...o.team, tactics: { ...o.team.tactics, [tk]: t } }; if (simulateMatch(a, b, { seed: `rs-${i}-${k}`, bestOf: 3, log: false, params }).result.winner === 0) w++; g++; } });
      out[mk][m][t] = +(100 * w / g).toFixed(1);
    }
    console.log(`${m.padEnd(10)}${theirs.map(t => (out[mk][m][t] + '%').padStart(9)).join('')}`);
  }
}
fs.writeFileSync(new URL('./out/rps/schools.json', here), JSON.stringify(out, null, 1));
