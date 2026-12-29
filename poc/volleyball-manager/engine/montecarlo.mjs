// Monte Carlo harness: run many matches, aggregate box scores, derive calibration metrics.
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { simulateMatch } from './engine.mjs';
import { generateTeam, cloneTeam, shiftStats } from './teamgen.mjs';

const r1 = x => (x == null || Number.isNaN(x) ? null : Math.round(x * 10) / 10);
const r3 = x => (x == null || Number.isNaN(x) ? null : Math.round(x * 1000) / 1000);
const pct = (a, b) => (b ? r1((100 * a) / b) : null);

function addInto(dst, src) {
  for (const k of Object.keys(src)) {
    const v = src[k];
    if (typeof v === 'number') dst[k] = (dst[k] || 0) + v;
    else if (v && typeof v === 'object') dst[k] = addInto(dst[k] || (Array.isArray(v) ? [] : {}), v);
  }
  return dst;
}

// teams(i) -> [teamA, teamB]. Returns aggregated raw counts + derived metrics.
export function runBatch({ n, teams, params, bestOf = 3, seed = 'mc', perTeam = false }) {
  const agg = [{}, {}], match = {};
  let winA = 0, sets = 0, pointsA = 0, points = 0;
  for (let i = 0; i < n; i++) {
    const [a, b] = teams(i);
    const res = simulateMatch(a, b, { seed: `${seed}:${i}`, bestOf, params, log: false });
    if (res.result.winner === 0) winA++;
    sets += res.sets.length;
    addInto(agg[0], res.box.teams[0].totals);
    addInto(agg[1], res.box.teams[1].totals);
    addInto(match, res.box.match);
    pointsA += res.box.teams[0].totals.points;
    points += res.box.teams[0].totals.points + res.box.teams[1].totals.points;
  }
  const both = addInto(addInto({}, agg[0]), agg[1]);
  const out = { n, winPctA: pct(winA, n), pointShareA: Math.round((10000 * pointsA) / points) / 100, sets, all: metrics(both, match, sets * 2) };
  if (perTeam) {
    out.teamA = metrics(agg[0], match, sets, agg[1]);
    out.teamB = metrics(agg[1], match, sets, agg[0]);
  }
  return out;
}

const dist = arr => {
  const s = arr.reduce((a, b) => a + b, 0);
  return arr.map(x => pct(x, s));
};
const line = v => ({ att: v.att, killPct: pct(v.kills, v.att), errPct: pct(v.err, v.att), blockedPct: pct(v.blocked, v.att), eff: v.att ? r3((v.kills - v.err - v.blocked) / v.att) : null });

// b = summed team totals, m = summed match box, teamSets = number of team-sets in the sum
export function metrics(b, m, teamSets) {
  const sv = b.serves, rec = b.rec;
  const insys = { att: b.killByGrade['#'].att + b.killByGrade['+'].att, kills: b.killByGrade['#'].kills + b.killByGrade['+'].kills };
  return {
    serve: {
      errorPct: pct(b.serveErrors, sv), acePct: pct(b.aces, sv), overpassPct: pct(rec['/'], sv), poorPct: pct(rec['-'], sv),
      mediumPct: pct(rec['!'], sv), goodPct: pct(rec['+'], sv), perfectPct: pct(rec['#'], sv),
      byType: Object.fromEntries(Object.entries(b.serveByType).map(([k, v]) => [k, { share: pct(v.n, sv), acePct: pct(v.ace, v.n), errorPct: pct(v.err, v.n), breakPointPct: pct(v.bp, v.n) }])),
    },
    sideoutPct: pct(b.so, b.soOpp),
    pointsOnOwnServePct: pct(b.pointsOnServe, b.points),
    firstBallSideoutPct: pct(b.fbKill, b.fbOpp),
    firstBallSideoutInclServeErrorsPct: pct(b.fbsoIncl, b.soOpp),
    sideoutByPass: Object.fromEntries(Object.entries(b.soByGrade).map(([k, v]) => [k, pct(v.won, v.n)])),
    attack: {
      killPct: pct(b.kills, b.att), errorPct: pct(b.attErrors, b.att), blockedPct: pct(b.blocked, b.att), continuePct: pct(b.continues, b.att),
      eff: r3((b.kills - b.attErrors - b.blocked) / b.att),
      killInSystemPct: pct(insys.kills, insys.att),
      killByPass: Object.fromEntries(Object.entries(b.killByGrade).map(([k, v]) => [k, pct(v.kills, v.att)])),
      byBlockers: Object.fromEntries(Object.entries(b.killByBlockers).map(([k, v]) => [k, { share: pct(v.att, b.att), killPct: pct(v.kills, v.att), stuffPct: pct(v.blocked, v.att), errPct: pct(v.err, v.att) }])),
      byTempo: Object.fromEntries(Object.entries(b.killByTempo).map(([k, v]) => [k, { share: pct(v.att, b.att), ...line(v) }])),
      sideoutByTempo: Object.fromEntries(Object.entries(b.soKillByTempo).map(([k, v]) => [k, line(v)])),
      byPosition: Object.fromEntries(Object.entries(b.killByPos).filter(([, v]) => v.att).map(([k, v]) => [k, { share: pct(v.att, b.att), ...line(v) }])),
      quick: line(b.quickAtt), pin: line(b.pinAtt),
      shots: Object.fromEntries(Object.entries(b.shots).map(([k, v]) => [k, pct(v, b.att)])),
    },
    blockersFaced: Object.fromEntries(Object.entries(b.blockersBy).map(([k, v]) => [k, dist(v)])),
    middleHeldPct: pct(b.held, b.heldOpp),
    quickSetShareWhenLive: pct(b.quickSet, b.quickLive),
    setQuality: { poorPct: pct(b.setQuality.poor, b.sets), okPct: pct(b.setQuality.ok, b.sets), perfectPct: pct(b.setQuality.perfect, b.sets), errorPct: pct(b.setErrors, b.sets), emergencyPct: pct(b.emergencySets, b.optionsN) },
    options: { avgThreats: r3(b.optionsSum / b.optionsN), avgRoutes: r3(b.routesSum / b.optionsN), byPass: Object.fromEntries(Object.entries(b.optionsByGrade).map(([k, v]) => [k, v.n ? r3(v.sum / v.n) : null])) },
    rally: {
      avgContacts: r3(m.contacts / m.rallies), avgNetCrossings: r3(m.netCrossings / m.rallies), noAttackPct: pct(m.ralliesNoAttack, m.rallies),
      endOnFirstAttackPct: pct(m.ralliesEndFirstAttack, m.rallies), secondAttackPct: pct(m.rallies2plus, m.rallies), fourPlusAttacksPct: pct(m.rallies4plus, m.rallies),
    },
    perTeamPerSet: { stuffs: r3(b.stuffs / teamSets), aces: r3(b.aces / teamSets), serveErrors: r3(b.serveErrors / teamSets), digs: r3(b.digs / teamSets), attacks: r3(b.att / teamSets), subs: r3(b.subs / teamSets), timeouts: r3(b.timeouts / teamSets) },
    sets: { meanLoserScore: r3(m.loserScoreSum / m.sets25), deucePct: pct(m.deuceSets, m.sets25) },
    pointsByReason: Object.fromEntries(Object.entries(b.pointsByReason).map(([k, v]) => [k, pct(v, b.points)])),
  };
}

// Standard team factories
export const mirror = (delta = 0, mod) => i => {
  const a = generateTeam('g' + i, { id: 'A', name: 'Home' });
  const b = cloneTeam(a, 'B', 'Away');
  if (delta) shiftStats(a, delta);
  if (mod) mod(a, b, i);
  return [a, b];
};
export const independent = () => i => [generateTeam('h' + i, { id: 'A', name: 'Home' }), generateTeam('a' + i, { id: 'B', name: 'Away' })];

export const TARGETS = [
  ['serve error %', m => m.serve.errorPct, 10, 14], ['ace %', m => m.serve.acePct, 7, 10], ['overpass / %', m => m.serve.overpassPct, 4, 5],
  ['poor - %', m => m.serve.poorPct, 15, 18], ['medium ! %', m => m.serve.mediumPct, 18, 22], ['good + %', m => m.serve.goodPct, 22, 25], ['perfect # %', m => m.serve.perfectPct, 15, 20],
  ['sideout %', m => m.sideoutPct, 55, 60], ['first-ball sideout % (first-attack kill / in-play reception)', m => m.firstBallSideoutPct, 33, 45],
  ['points on own serve %', m => m.pointsOnOwnServePct, 33, 45],
  ['sideout on # %', m => m.sideoutByPass['#'], 64, 70], ['sideout on + %', m => m.sideoutByPass['+'], 64, 70], ['sideout on ! %', m => m.sideoutByPass['!'], 57, 63],
  ['sideout on - %', m => m.sideoutByPass['-'], 50, 56], ['sideout on / %', m => m.sideoutByPass['/'], 28, 38],
  ['kill %', m => m.attack.killPct, 38, 44], ['attack error %', m => m.attack.errorPct, 9, 12], ['blocked %', m => m.attack.blockedPct, 7, 9], ['continue %', m => m.attack.continuePct, 30, 40],
  ['hitting efficiency', m => m.attack.eff, 0.18, 0.26], ['kill % in system (#/+)', m => m.attack.killInSystemPct, 50, 55], ['kill % off -', m => m.attack.killByPass['-'], 33, 39],
  ['sideout kill % 1st tempo', m => m.attack.sideoutByTempo[1].killPct, 52, 55], ['sideout kill % 2nd tempo', m => m.attack.sideoutByTempo[2].killPct, 50, 55], ['sideout kill % high ball', m => m.attack.sideoutByTempo[3].killPct, 36, 42],
  ['kill % vs 0 blockers', m => m.attack.byBlockers[0].killPct, 75, 80], ['kill % vs 1', m => m.attack.byBlockers[1].killPct, 55, 60], ['kill % vs 2', m => m.attack.byBlockers[2].killPct, 40, 45], ['kill % vs 3', m => m.attack.byBlockers[3].killPct, 28, 33],
  ['stuff % vs 1', m => m.attack.byBlockers[1].stuffPct, 3.5, 6.5], ['stuff % vs 2', m => m.attack.byBlockers[2].stuffPct, 8, 12], ['stuff % vs 3', m => m.attack.byBlockers[3].stuffPct, 12, 18],
  ['middle held/delayed % (quick live, set elsewhere)', m => m.middleHeldPct, 50, 100], ['quick share of sets when live %', m => m.quickSetShareWhenLive, 25, 40],
  ['contacts per rally', m => m.rally.avgContacts, 5.5, 7], ['net crossings per rally', m => m.rally.avgNetCrossings, 1.5, 2.5], ['rallies ending on first attack %', m => m.rally.endOnFirstAttackPct, 44, 56],
  ['rallies with a second attack %', m => m.rally.secondAttackPct, 25, 35], ['rallies with 4+ attacks %', m => m.rally.fourPlusAttacksPct, 5, 12],
  ['stuffs per team per set', m => m.perTeamPerSet.stuffs, 1.5, 2.5], ['aces per team per set', m => m.perTeamPerSet.aces, 1.5, 2.5], ['serve errors per team per set', m => m.perTeamPerSet.serveErrors, 2.5, 4], ['digs per team per set', m => m.perTeamPerSet.digs, 9, 12],
  ['mean loser score (sets to 25)', m => m.sets.meanLoserScore, 19, 21.5], ['sets past 24-24 %', m => m.sets.deucePct, 10, 18],
];

export function scorecard(m) {
  return TARGETS.map(([name, f, lo, hi]) => {
    const v = f(m);
    return { name, value: v, lo, hi, ok: v != null && v >= lo && v <= hi };
  });
}

export function printScorecard(m) {
  for (const s of scorecard(m)) console.log(`${s.ok ? ' ok ' : 'MISS'} ${s.name.padEnd(62)} ${String(s.value).padStart(7)}   [${s.lo}-${s.hi}]`);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const n = Number(process.argv[2] || 3000);
  const t0 = Date.now();
  const base = runBatch({ n, teams: mirror(), seed: 'cal' });
  printScorecard(base.all);
  console.log('blockers faced', JSON.stringify(base.all.blockersFaced));
  console.log('serve by type', JSON.stringify(base.all.serve.byType));
  const indep = runBatch({ n, teams: independent(), seed: 'cal-ind' });
  const sens = {};
  for (const d of [0.25, 0.5, 1.0]) {
    const r = runBatch({ n, teams: mirror(d), seed: 'sens' + d, perTeam: true });
    sens['+' + d] = { matchWinPct: r.winPctA, pointSharePct: r.pointShareA, sideoutStrong: r.teamA.sideoutPct, sideoutWeak: r.teamB.sideoutPct };
    console.log(`+${d} all stats: win ${r.winPctA}%  points ${r.pointShareA}%  SO ${r.teamA.sideoutPct} vs ${r.teamB.sideoutPct}`);
  }
  const dir = join(dirname(fileURLToPath(import.meta.url)), 'out');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'calibration.json'), JSON.stringify({ matchesPerCell: n, bestOf: 3, evenMirror: { winPctA: base.winPctA, metrics: base.all, scorecard: scorecard(base.all) },
    independentTeams: { winPctA: indep.winPctA, metrics: indep.all, scorecard: scorecard(indep.all) }, sensitivity: sens }, null, 1));
  console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
