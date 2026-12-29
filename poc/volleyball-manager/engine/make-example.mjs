// Finds an interesting close best-of-3 between two evenly matched generated teams and writes
// out/example-match.json + out/example-match.txt.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { simulateMatch } from './engine.mjs';
import { generateTeam } from './teamgen.mjs';
import { formatMatch } from './commentary.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(dir, { recursive: true });
let best = null;
for (let p = 0; p < 40 && (!best || best.score < 9); p++) {
  const a = generateTeam('ex-home-' + p, { id: 'HSZ', name: 'Hoshizora High' });
  const b = generateTeam('ex-away-' + p, { id: 'MNT', name: 'Minato Tech' });
  let w = 0;
  for (let i = 0; i < 400; i++) if (simulateMatch(a, b, { seed: `ev${p}:${i}`, log: false }).result.winner === 0) w++;
  if (w < 190 || w > 210) continue; // evenly matched pair: 47.5-52.5% over 400 matches
  for (let s = 0; s < 400; s++) {
    const seed = `example-${p}-${s}`;
    const m = simulateMatch(a, b, { seed, log: false });
    if (m.sets.length !== 3) continue;
    const margins = m.sets.map(x => Math.abs(x.score[0] - x.score[1]));
    const deuce = m.sets.filter(x => Math.min(...x.score) >= 24).length;
    const t = m.box.teams.map(x => x.totals);
    let score = deuce * 2 + (margins.every(x => x <= 3) ? 3 : 0) + (m.box.match.longestRally >= 8 ? 1 : 0) + (t[0].subs + t[1].subs >= 2 ? 1 : 0) + (t[0].timeouts + t[1].timeouts >= 3 ? 1 : 0)
      + (Math.min(...m.sets[2].score) >= 24 ? 2 : 0) + (t[0].stuffs + t[1].stuffs >= 12 ? 1 : 0);
    if (!best || score > best.score) best = { score, seed, a, b, evenPct: w / 4 };
  }
}
const log = simulateMatch(best.a, best.b, { seed: best.seed, bestOf: 3 });
writeFileSync(join(dir, 'example-match.json'), JSON.stringify(log));
writeFileSync(join(dir, 'example-match.txt'), formatMatch(log));
writeFileSync(join(dir, 'example-teams.json'), JSON.stringify({ teamA: best.a, teamB: best.b }, null, 1));
console.log(`seed ${best.seed} (interest score ${best.score}; pair splits ${best.evenPct}% over 400 matches): ${log.sets.map(s => s.score.join('-')).join(', ')}`);
