// Picks the example match for the proposal page: the user's school against its closest-rated
// rival, a close three-setter the user wins. Writes out/example-match.json and .txt.
import fs from 'node:fs';
import { simulateMatch } from '../engine/engine.mjs';
import { formatMatch } from '../engine/commentary.mjs';

const here = new URL('.', import.meta.url);
const schools = JSON.parse(fs.readFileSync(new URL('../builder/out/schools.json', here), 'utf8')).schools;
const tries = Number(process.argv[2] || 400);
const user = schools.find(s => s.isUser);
const rivalOf = s => ({ ...s.team, ai: true });
const rival = schools.filter(s => !s.isUser).sort((a, b) => Math.abs(a.summary.starterRating - user.summary.starterRating) - Math.abs(b.summary.starterRating - user.summary.starterRating))[0];
let best = null, wins = 0;
for (let n = 0; n < tries; n++) {
  const seed = `fixture-w1-tue-${n}`;
  const m = simulateMatch(user.team, rivalOf(rival), { seed, bestOf: 3, log: false });
  if (m.result.winner === 0) wins++;
  if (m.result.winner !== 0 || m.sets.length !== 3) continue;
  const score = m.sets.reduce((a, s) => a + Math.abs(s.score[0] - s.score[1]), 0) + (m.sets.some(s => Math.max(...s.score) > 27) ? 0 : 2);
  if (!best || score < best.score) best = { seed, score };
}
if (!best) throw new Error('no three-set win found; raise the number of tries');
const match = simulateMatch(user.team, rivalOf(rival), { seed: best.seed, bestOf: 3 });
match.meta.pickedFrom = tries;
match.meta.userWinPct = +(100 * wins / tries).toFixed(1);
match.meta.rival = { name: rival.name, archetype: rival.archetype, strength: rival.strength };
fs.writeFileSync(new URL('./out/example-match.json', here), JSON.stringify(match));
fs.writeFileSync(new URL('./out/example-match.txt', here), formatMatch(match));
console.log(`${user.name} vs ${rival.name} (${rival.archetype}, ${rival.strength}), seed ${best.seed}: ${match.sets.map(s => s.score.join('-')).join(', ')} | user wins ${match.meta.userWinPct}% of ${tries}`);
