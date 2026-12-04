// Re-test on the 2d20 + quick-package defaults with the reworked builder's schools:
// physical profile by position (before / after), new builds vs old builds head to head,
// and the ten-school round robin.
import fs from 'node:fs';
import { simulateMatch } from '../engine/engine.mjs';

const here = new URL('.', import.meta.url);
const load = p => JSON.parse(fs.readFileSync(new URL(p, here), 'utf8')).schools;
const now = load('../builder/out/schools.json');
const before = load('../builder/out/schools-before-height.json');
const N = Number(process.argv[2] || 60);
const avg = a => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : null);

const phys = schools => {
  const by = {};
  for (const s of schools) {
    const starters = new Set([...s.team.lineup.rotation, s.team.lineup.libero]);
    for (const p of s.team.players) {
      if (!starters.has(p.id)) continue;
      (by[p.position] ??= { h: [], sp: [], bl: [] });
      by[p.position].h.push(p.heightCm); by[p.position].sp.push(p.spikeReachCm); by[p.position].bl.push(p.blockReachCm);
    }
  }
  return Object.fromEntries(Object.entries(by).map(([k, v]) => [k, { n: v.h.length, heightCm: avg(v.h), min: Math.min(...v.h), max: Math.max(...v.h), spikeReachCm: avg(v.sp), blockReachCm: avg(v.bl) }]));
};
const out = { matchesPerPairing: N, physicalBefore: phys(before), physicalNow: phys(now) };
console.log('starters, before:', JSON.stringify(out.physicalBefore));
console.log('starters, now:   ', JSON.stringify(out.physicalNow));

// Same school, same seeds: reworked-builder squad vs the previous builder's squad.
out.newVsOld = now.map((s, i) => {
  let w = 0;
  const n = N * 5;
  for (let k = 0; k < n; k++) if (simulateMatch(s.team, before[i].team, { seed: `nvo-${i}-${k}`, bestOf: 3, log: false }).result.winner === 0) w++;
  return { name: s.name, archetype: s.archetype, newBuildWinPct: +(100 * w / n).toFixed(1) };
});
console.log('new builds vs old builds:', out.newVsOld.map(r => `${r.name} ${r.newBuildWinPct}%`).join(' | '), '| mean', avg(out.newVsOld.map(r => r.newBuildWinPct)));

// Round robin. Every school but the user's is computer-run (ai: true); vary false keeps them on house plans.
const league = vary => {
  const params = { plans: { ai: { vary } } };
  const rec = now.map(s => ({ name: s.name, archetype: s.archetype, strength: s.strength, rating: s.summary.starterRating, w: 0, l: 0, pf: 0, pa: 0 }));
  const upsets = { n: 0, lowerRatedWins: 0 };
  const team = s => (s.isUser ? s.team : { ...s.team, ai: true });
  for (let i = 0; i < now.length; i++) for (let j = i + 1; j < now.length; j++) for (let k = 0; k < N; k++) {
    const m = simulateMatch(team(now[i]), team(now[j]), { seed: `lg-${i}-${j}-${k}`, bestOf: 3, log: false, params });
    const w = m.result.winner === 0 ? i : j, l = w === i ? j : i;
    rec[w].w++; rec[l].l++;
    if (rec[w].rating !== rec[l].rating) { upsets.n++; if (rec[w].rating < rec[l].rating) upsets.lowerRatedWins++; }
    for (const s of m.sets) { rec[i].pf += s.score[0]; rec[i].pa += s.score[1]; rec[j].pf += s.score[1]; rec[j].pa += s.score[0]; }
  }
  const rows = rec.map(r => ({ name: r.name, archetype: r.archetype, strength: r.strength, rating: r.rating, winPct: +(100 * r.w / (r.w + r.l)).toFixed(1), pointShare: +(100 * r.pf / (r.pf + r.pa)).toFixed(1) })).sort((a, b) => b.winPct - a.winPct);
  return { rows, upsetPct: +(100 * upsets.lowerRatedWins / upsets.n).toFixed(1) };
};
const fixed = league(false), varied = league(true);
out.league = varied.rows;
out.upsetPct = varied.upsetPct;
out.leagueFixed = fixed.rows;
out.upsetPctFixed = fixed.upsetPct;
for (const [label, L] of [['house plans only', fixed], ['computer-run schools vary and react', varied]]) {
  console.log(`league, ${label}:`);
  for (const r of L.rows) {
    const f = fixed.rows.find(x => x.name === r.name);
    console.log(`  ${r.name.padEnd(22)} ${r.archetype.padEnd(18)} ${r.strength.padEnd(14)} rating ${String(r.rating).padEnd(5)} win ${String(r.winPct).padStart(5)}%  pts ${r.pointShare}%${L === varied ? `  (${r.winPct - f.winPct >= 0 ? '+' : ''}${(r.winPct - f.winPct).toFixed(1)})` : ''}`);
  }
  console.log('lower-rated school wins', L.upsetPct + '% of matches');
}
fs.writeFileSync(new URL('./out/retest.json', here), JSON.stringify(out, null, 1));
