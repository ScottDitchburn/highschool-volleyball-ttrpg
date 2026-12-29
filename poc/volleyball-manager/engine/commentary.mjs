// Plain-text commentary dump of a match log.
export function formatMatch(log) {
  const names = log.teams.map(t => t.name);
  const out = [];
  out.push(`${names[0]} vs ${names[1]}  (best of ${log.meta.bestOf}, seed "${log.meta.seed}", engine ${log.meta.engineVersion}, K=${log.meta.K})`);
  out.push(`Result: ${names[log.result.winner]} win ${log.result.setsWon[log.result.winner]}-${log.result.setsWon[1 - log.result.winner]}  (${log.sets.map(s => s.score.join('-')).join(', ')})`);
  out.push('Roll notation: kept d20 + stat + modifiers = total. Margins are from the point of view named in the line.');
  for (const set of log.sets) {
    out.push('', `================ SET ${set.n} (to ${set.target}) ================`);
    for (const r of set.rallies) {
      out.push('', `[${r.scoreBefore[0]}-${r.scoreBefore[1]}] rally ${r.n} - ${names[r.servingTeam]} serving`);
      for (const e of r.events) out.push(`   ${e.type.padEnd(12)} ${e.text}`);
      out.push(`   => point ${names[r.winner]} (${r.reason}), ${r.scoreAfter[0]}-${r.scoreAfter[1]}  [${r.netCrossings} net crossings, ${r.contacts} contacts]`);
    }
    out.push('', `SET ${set.n} to ${names[set.winner]}: ${set.score[0]}-${set.score[1]}`);
  }
  out.push('', '================ BOX SCORE ================');
  for (const t of log.box.teams) {
    const b = t.totals, d = t.derived;
    out.push('', `${t.name}: ${b.points} pts | sideout ${d.sideoutPct}% | first-ball sideout ${d.firstBallSideoutPct}% | kill ${d.killPct}% eff ${d.hittingEff} | aces ${b.aces} serve errors ${b.serveErrors} | stuffs ${b.stuffs} digs ${b.digs} | avg threats ${d.avgLiveOptions}`);
    out.push(`  kill% by pass ${JSON.stringify(d.killPctByGrade)}  by blockers ${JSON.stringify(d.killPctByBlockers)}`);
    out.push('  #  name         pos  pts | srv ace err | rec  #  +  !  -  /  = | att  k  e  b   eff | ast | blk tch | dig');
    for (const p of t.players) {
      const rec = p.rec, nrec = Object.values(rec).reduce((a, c) => a + c, 0);
      if (!p.serves && !nrec && !p.att && !p.sets && !p.digs && !p.stuffs && !p.blockTouches) continue;
      const f = (x, w = 3) => String(x).padStart(w);
      out.push(`  ${f(p.number, 2)} ${p.name.padEnd(12)} ${p.position.padEnd(3)} ${f(p.points)} | ${f(p.serves)} ${f(p.aces)} ${f(p.serveErrors)} | ${f(nrec)} ${f(rec['#'], 2)} ${f(rec['+'], 2)} ${f(rec['!'], 2)} ${f(rec['-'], 2)} ${f(rec['/'], 2)} ${f(rec['='], 2)} | ${f(p.att)} ${f(p.kills, 2)} ${f(p.attErrors, 2)} ${f(p.blocked, 2)} ${f(p.hittingEff == null ? '-' : p.hittingEff.toFixed(3), 6)} | ${f(p.assists)} | ${f(p.stuffs)} ${f(p.blockTouches)} | ${f(p.digs)}`);
    }
  }
  const m = log.box.match;
  out.push('', `Rallies ${m.rallies}, avg contacts ${m.avgContacts}, avg net crossings ${m.avgNetCrossings}, longest rally ${m.longestRally} crossings.`);
  return out.join('\n') + '\n';
}
