// Quick tuning probe: node tune.mjs [n] ['{"json":"param overrides"}'] [delta]
import { runBatch, mirror, printScorecard } from './montecarlo.mjs';
const n = Number(process.argv[2] || 600);
const params = process.argv[3] ? JSON.parse(process.argv[3]) : undefined;
const delta = Number(process.argv[4] || 0);
const r = runBatch({ n, teams: mirror(delta), seed: 'tune', params, perTeam: !!delta });
if (delta) console.log(`+${delta}: win ${r.winPctA}% points ${r.pointShareA}% SO ${r.teamA.sideoutPct} vs ${r.teamB.sideoutPct}`);
else {
  const m = r.all;
  printScorecard(m);
  console.log('blockers', JSON.stringify(m.blockersFaced));
  console.log('serveType', JSON.stringify(m.serve.byType));
  console.log('byBlockers', JSON.stringify(m.attack.byBlockers));
  console.log('byTempo', JSON.stringify(m.attack.byTempo));
  console.log('byPos', JSON.stringify(m.attack.byPosition));
  console.log('quick', JSON.stringify(m.attack.quick), 'pin', JSON.stringify(m.attack.pin));
  console.log('killByPass', JSON.stringify(m.attack.killByPass), 'setQ', JSON.stringify(m.setQuality));
  console.log('options', JSON.stringify(m.options), 'shots', JSON.stringify(m.attack.shots), 'perSet', JSON.stringify(m.perTeamPerSet));
}
