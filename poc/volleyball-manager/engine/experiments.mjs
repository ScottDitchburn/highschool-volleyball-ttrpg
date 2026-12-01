// Experiments E1-E6. node experiments.mjs [scale]   (scale multiplies matches per cell, default 1)
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { simulateMatch } from './engine.mjs';
import { ABILITIES } from './abilities.mjs';
import { generateTeam, cloneTeam, applyArchetype } from './teamgen.mjs';
import { runBatch, mirror } from './montecarlo.mjs';

const scale = Number(process.argv[2] || 1);
// optional 3rd argument: comma list of blocks to run (E3,E4,E5,serve,E6); results are merged into out/experiments.json
const only = process.argv[3] ? process.argv[3].split(',') : null;
const want = k => !only || only.includes(k);
const N = n => Math.max(50, Math.round(n * scale));
const out = { generated: 'experiments.mjs', scale };
const t00 = Date.now();
const log = (...a) => console.log(...a);
const headline = m => ({
  sideoutPct: m.sideoutPct, acePct: m.serve.acePct, serveErrorPct: m.serve.errorPct, perfectPassPct: m.serve.perfectPct, poorPassPct: m.serve.poorPct,
  killPct: m.attack.killPct, blockedPct: m.attack.blockedPct, eff: m.attack.eff, stuffsPerSet: m.perTeamPerSet.stuffs, digsPerSet: m.perTeamPerSet.digs,
  netCrossings: m.rally.avgNetCrossings, meanLoserScore: m.sets.meanLoserScore, deucePct: m.sets.deucePct,
});
function sensitivity(params, n, tag) {
  const o = {};
  for (const d of [0.25, 0.5, 1.0]) {
    const r = runBatch({ n, teams: mirror(d), params, seed: `${tag}:${d}`, perTeam: true });
    o['+' + d] = { winPct: r.winPctA, pointSharePct: r.pointShareA, sideout: [r.teamA.sideoutPct, r.teamB.sideoutPct] };
  }
  return o;
}

// E1 (die shape) and E2 (stat weight) belong to the first tuning. They ran on the engine kept in
// legacy-2d12scale/; their results are in out/experiments-2d12-half.json.

// ---------------------------------------------------------------- E3 options
if (want('E3')) {
  log('\n== E3 option bonus / archetypes ==');
  const side = t => ({ avgThreats: t.options.avgThreats, avgRoutes: t.options.avgRoutes, killPct: t.attack.killPct, killInSystemPct: t.attack.killInSystemPct, eff: t.attack.eff, sideoutPct: t.sideoutPct,
    firstBallSideoutPct: t.firstBallSideoutPct, blockersFacedSharePct: Object.fromEntries(Object.entries(t.attack.byBlockers).map(([k, v]) => [k, v.share])),
    avgBlockersFaced: +(Object.entries(t.attack.byBlockers).reduce((a, [k, v]) => a + k * v.share, 0) / 100).toFixed(3), middleHeldPct: t.middleHeldPct });
  const arch = (a, b) => (ta, tb) => { applyArchetype(ta, a); applyArchetype(tb, b); };
  const cells = {
    'generated teams, deception ON': { mod: null, params: {} },
    'generated teams, deception OFF': { mod: null, params: { deception: { enabled: false } } },
    'full-combo (A) vs two-pin (B), deception ON': { mod: arch('full-combo', 'two-pin'), params: {} },
    'full-combo (A) vs two-pin (B), deception OFF': { mod: arch('full-combo', 'two-pin'), params: { deception: { enabled: false } } },
    'full-combo (A) vs full-combo (B)': { mod: arch('full-combo', 'full-combo'), params: {} },
    'two-pin (A) vs two-pin (B)': { mod: arch('two-pin', 'two-pin'), params: {} },
  };
  out.E3 = {};
  for (const [name, c] of Object.entries(cells)) {
    const r = runBatch({ n: N(3000), teams: mirror(0, c.mod), params: c.params, seed: 'e3', perTeam: true });
    out.E3[name] = { matchWinPctA: r.winPctA, pointSharePctA: r.pointShareA, A: side(r.teamA), B: side(r.teamB) };
    log(name.padEnd(46), `winA ${r.winPctA}% | A: thr ${r.teamA.options.avgThreats} kill ${r.teamA.attack.killPct} SO ${r.teamA.sideoutPct} blk ${out.E3[name].A.avgBlockersFaced} ${JSON.stringify(out.E3[name].A.blockersFacedSharePct)} | B: thr ${r.teamB.options.avgThreats} kill ${r.teamB.attack.killPct} SO ${r.teamB.sideoutPct} blk ${out.E3[name].B.avgBlockersFaced} ${JSON.stringify(out.E3[name].B.blockersFacedSharePct)}`);
  }
}

// ---------------------------------------------------------------- E4 ability value
if (want('E4')) {
  log('\n== E4 ability value (max tier on one starter vs not owned) ==');
  const IDX = { S: 0, WS: 1, MB: 2, OP: 3, Li: 6 };
  const list = [['jump-serve', 'OP'], ['jump-serve', 'WS'], ['jump-float-serve', 'S'], ['read-block', 'MB'], ['guess-blocking', 'MB'], ['double-jump', 'MB'], ['swing-block', 'MB'],
    ['route-running-mb', 'MB'], ['route-running-ws', 'WS'], ['backrow-attack', 'WS'], ['backrow-attack', 'OP'], ['setting-form', 'S'], ['athletic-setting', 'S'], ['emergency-setting', 'Li'],
    ['playcalling', 'S'], ['setter-dumps', 'S'], ['tooling-the-block', 'WS'], ['hitting-angles', 'WS'], ['block-breaker', 'OP'], ['out-of-system-hitting', 'WS'],
    ['hustle', 'Li'], ['block-follow', 'Li'], ['form-reading', 'Li'], ['overhand-pass', 'Li'], ['mental-fortitude', 'WS'], ['captain-reliability', 'S'], ['left-handed', 'OP']];
  out.E4 = { note: 'Mirror teams; team A gives one starter the ability at max tier, team B has that starter without it. n matches per row; win% SE about 0.8 points at n=4000 (0.56 at n=8000), point share SE about 0.07 (0.05). Both jump-serve and jump-float-serve are removed from the comparison player on B (he serves a standing float).', rows: [] };
  const run = (label, mod) => {
    const r = runBatch({ n: N(4000), teams: mirror(0, mod), seed: 'e4b' });
    const row = { ability: label, matchWinPct: r.winPctA, winDelta: +(r.winPctA - 50).toFixed(1), pointSharePct: r.pointShareA, pointShareDelta: +(r.pointShareA - 50).toFixed(2) };
    out.E4.rows.push(row);
    log(label.padEnd(34), `win ${String(r.winPctA).padStart(5)}%  (${row.winDelta >= 0 ? '+' : ''}${row.winDelta})   point share ${r.pointShareA}%`);
  };
  run('(control: identical teams)', null);
  for (const [id, pos] of list) {
    const max = ABILITIES[id].maxTier;
    run(`${id} ${max} on ${pos}`, (a, b) => {
      const pa = a.players[IDX[pos]], pb = b.players[IDX[pos]];
      if (id === 'captain-reliability') for (const t of [a, b]) for (const p of t.players) delete p.abilities[id];
      if (id.includes('serve')) for (const p of [pa, pb]) { delete p.abilities['jump-serve']; delete p.abilities['jump-float-serve']; }
      if (id === 'route-running-mb') for (const t of [a, b]) t.players[0].stats.Set = Math.max(3.5, t.players[0].stats.Set);
      delete pb.abilities[id];
      pa.abilities[id] = max;
    });
  }
  for (const [stat, pos, d] of [['Spike', 'WS', 0.5], ['Set', 'S', 0.5], ['Pass', 'Li', 0.5], ['Block', 'MB', 0.5]]) run(`yardstick: +${d} ${stat} on ${pos}`, a => { a.players[IDX[pos]].stats[stat] += d; });
  run('yardstick: +0.25 all stats, 1 WS', a => { for (const s of Object.keys(a.players[1].stats)) a.players[1].stats[s] += 0.25; });
}

// ---------------------------------------------------------------- E5 tactics
if (want('E5')) {
  log('\n== E5 tactics ==');
  out.E5 = { serveRisk: {}, blockScheme: {}, serveTarget: {}, tempo: {} };
  for (const opp of ['quick-heavy', 'pin-heavy']) {
    for (const risk of ['safe', 'normal', 'aggressive']) {
      const r = runBatch({ n: N(3000), teams: mirror(0, (a, b) => { a.tactics.serveRisk = risk; applyArchetype(b, opp); }), seed: 'e5', perTeam: true });
      const sv = r.teamA.serve;
      const bp = +(100 - r.teamB.sideoutPct).toFixed(1);
      out.E5.serveRisk[`${risk} vs ${opp}`] = { matchWinPct: r.winPctA, pointSharePct: r.pointShareA, acePct: sv.acePct, serveErrorPct: sv.errorPct, breakPointPct: bp, oppPerfectOrGoodPassPct: +(sv.perfectPct + sv.goodPct).toFixed(1) };
      log(`serveRisk ${risk.padEnd(10)} vs ${opp.padEnd(11)} win ${r.winPctA}% pts ${r.pointShareA}% ace ${sv.acePct} err ${sv.errorPct} BP ${bp}`);
    }
    for (const scheme of ['read', 'commit', 'stack']) {
      const r = runBatch({ n: N(3000), teams: mirror(0, (a, b) => { a.tactics.blockScheme = scheme; applyArchetype(b, opp); }), seed: 'e5', perTeam: true });
      const o = r.teamB.attack;
      out.E5.blockScheme[`${scheme} vs ${opp}`] = { matchWinPct: r.winPctA, pointSharePct: r.pointShareA, oppKillPct: o.killPct, oppQuickKillPct: o.quick.killPct, oppPinKillPct: o.pin.killPct, oppBlockedPct: o.blockedPct,
        oppBlockersFacedSharePct: Object.fromEntries(Object.entries(o.byBlockers).map(([k, v]) => [k, v.share])), oppSideoutPct: r.teamB.sideoutPct };
      log(`blockScheme ${scheme.padEnd(8)} vs ${opp.padEnd(11)} win ${r.winPctA}% pts ${r.pointShareA}% oppKill ${o.killPct} (quick ${o.quick.killPct} pin ${o.pin.killPct}) oppBlocked ${o.blockedPct} oppSO ${r.teamB.sideoutPct}`);
    }
  }
  for (const target of ['weakest', 'ace', 'zone']) {
    const r = runBatch({ n: N(3000), teams: mirror(0, a => { a.tactics.serveTarget = target; }), seed: 'e5', perTeam: true });
    out.E5.serveTarget[target] = { matchWinPct: r.winPctA, pointSharePct: r.pointShareA, acePct: r.teamA.serve.acePct, breakPointPct: +(100 - r.teamB.sideoutPct).toFixed(1) };
    log(`serveTarget ${target.padEnd(8)} win ${r.winPctA}% pts ${r.pointShareA}% ace ${r.teamA.serve.acePct} BP ${(100 - r.teamB.sideoutPct).toFixed(1)}`);
  }
  for (const tempo of ['fast', 'balanced', 'high']) {
    const r = runBatch({ n: N(3000), teams: mirror(0, a => { a.tactics.tempo = tempo; }), seed: 'e5', perTeam: true });
    out.E5.tempo[tempo] = { matchWinPct: r.winPctA, pointSharePct: r.pointShareA, killPct: r.teamA.attack.killPct, sideoutPct: r.teamA.sideoutPct, setPoorPct: r.teamA.setQuality.poorPct };
    log(`tempo ${tempo.padEnd(8)} win ${r.winPctA}% pts ${r.pointShareA}% kill ${r.teamA.attack.killPct} SO ${r.teamA.sideoutPct}`);
  }
}

// ---------------------------------------------------------------- serve profile by type and tier
if (want('serve')) {
  log('\n== Serve profile (every server on team A forced to one serve type/tier; B is the unmodified clone) ==');
  out.serveProfile = { note: 'Break-point % = points won by A on its own serve.', rows: [] };
  for (const [type, tier] of [['float', 0], ['jump-float', 1], ['jump-float', 2], ['jump-float', 3], ['jump-float', 4], ['jump-float', 5], ['jump', 1], ['jump', 2], ['jump', 3], ['jump', 4], ['jump', 5]]) {
    const r = runBatch({ n: N(2000), seed: 'sv', perTeam: true, teams: mirror(0, a => {
      a.forceServe = type; a.forceServeTier = tier;
      for (const p of a.players) { delete p.abilities['jump-serve']; delete p.abilities['jump-float-serve']; if (type === 'jump') p.abilities['jump-serve'] = tier; if (type === 'jump-float') p.abilities['jump-float-serve'] = tier; }
    }) });
    const t = r.teamA.serve.byType[type];
    const row = { type, tier, acePct: t.acePct, errorPct: t.errorPct, breakPointPct: t.breakPointPct, matchWinPct: r.winPctA };
    out.serveProfile.rows.push(row);
    log(type.padEnd(11), 'tier', tier, 'ace', t.acePct, 'err', t.errorPct, 'BP', t.breakPointPct, 'match win', r.winPctA);
  }
}

// ---------------------------------------------------------------- E6 sanity
if (want('E6')) {
  log('\n== E6 sanity ==');
  const mk = i => [generateTeam('s' + i, { id: 'A', name: 'Home' }), generateTeam('t' + i, { id: 'B', name: 'Away' })];
  // determinism
  const [a0, b0] = mk(0);
  const j1 = JSON.stringify(simulateMatch(a0, b0, { seed: 'det', bestOf: 3 }));
  const j2 = JSON.stringify(simulateMatch(cloneTeam(a0), cloneTeam(b0), { seed: 'det', bestOf: 3 }));
  const j3 = JSON.stringify(simulateMatch(a0, b0, { seed: 'det2', bestOf: 3 }));
  const lite = simulateMatch(a0, b0, { seed: 'det', bestOf: 3, log: false });
  const full = JSON.parse(j1);
  const deterministic = j1 === j2, seedMatters = j1 !== j3, liteMatches = JSON.stringify(lite.box) === JSON.stringify(full.box) && JSON.stringify(lite.result) === JSON.stringify(full.result);
  // legality + reconstruction over logged matches
  const viol = {};
  const bad = (k, d) => { viol[k] = viol[k] || { count: 0, first: d }; viol[k].count++; };
  let modsChecked = 0, matches = 0, rallies = 0, events = 0, checks = 0, maxCross = 0, bytes = 0, capped = 0, subsMax = 0, toMax = 0, bo5 = 0, ms = 0;
  const nLegal = N(1000);
  for (let i = 0; i < nLegal; i++) {
    const [a, b] = mk(i);
    const bestOf = i % 5 === 0 ? 5 : 3;
    if (bestOf === 5) bo5++;
    const t0 = performance.now();
    const m = simulateMatch(a, b, { seed: 'legal' + i, bestOf });
    ms += performance.now() - t0;
    matches++;
    if (bestOf === 3) bytes += JSON.stringify(m).length;
    const pos = [new Map(a.players.map(p => [p.id, p.position])), new Map(b.players.map(p => [p.id, p.position]))];
    const need = Math.ceil(bestOf / 2);
    if (Math.max(...m.result.setsWon) !== need) bad('match length', { i });
    for (const set of m.sets) {
      const sc = [0, 0];
      const subs = [0, 0], tos = [0, 0];
      let prev = null;
      const target = set.n === bestOf ? (bestOf === 5 ? 15 : 25) : 25;
      if (set.target !== target) bad('set target', { i, set: set.n });
      for (const r of set.rallies) {
        rallies++;
        if (r.scoreBefore[0] !== sc[0] || r.scoreBefore[1] !== sc[1]) bad('score continuity', { i, set: set.n, rally: r.n });
        sc[r.winner]++;
        if (r.netCrossings > maxCross) maxCross = r.netCrossings;
        if (r.reason === 'rally_cap') capped++;
        let subbed = false;
        for (const t of [0, 1]) {
          const c = r.court[t];
          if (c.length !== 6 || new Set(c).size !== 6 || c.some(id => !pos[t].has(id))) bad('court has 6 distinct own players', { i, set: set.n, rally: r.n });
          for (const k of [1, 2, 3]) if (pos[t].get(c[k]) === 'Li') bad('libero in front row', { i, set: set.n, rally: r.n });
          if (c.filter(id => pos[t].get(id) === 'Li').length > 1) bad('two liberos on court', { i });
        }
        if (pos[r.servingTeam].get(r.court[r.servingTeam][0]) === 'Li') bad('libero serving', { i, set: set.n, rally: r.n });
        for (const e of r.events) {
          events++;
          if (e.type === 'substitution') { subs[e.team]++; subbed = true; }
          if (e.type === 'timeout') tos[e.team]++;
          if (e.type === 'serve' && e.player !== r.court[r.servingTeam][0]) bad('server is not court position 1', { i });
          if (e.type === 'attack') {
            const idx = r.court[e.team].indexOf(e.player);
            if (idx < 0) bad('attacker not on court', { i });
            if (pos[e.team].get(e.player) === 'Li') bad('libero attacking', { i });
            if ([0, 4, 5].includes(idx) && !['pipe', 'bic', 'D'].includes(e.route)) bad('back-row player on a front-row route', { i, route: e.route });
            for (const bl of e.blockers) { const bi = r.court[1 - e.team].indexOf(bl); if (![1, 2, 3].includes(bi)) bad('blocker not front row', { i }); }
            if (e.blockers.length > 3) bad('more than 3 blockers', { i });
          }
          for (const roll of [e.roll, e.vs]) {
            if (!roll) continue;
            checks++;
            const sum = roll.kept + roll.statValue + roll.mods.reduce((s, x) => s + x.value, 0);
            const expect = roll.dice.length ? sum : roll.total;
            if (Math.abs(expect - roll.total) > 0.021 && roll.dice.length) bad('roll total not reconstructible', { i, type: e.type, roll });
            if (roll.dice.length === 2 && roll.kept !== Math.max(...roll.dice)) bad('kept die is not the highest', { i });
            for (const x of roll.mods) if (Math.abs(x.value * 4 - Math.round(x.value * 4)) > 1e-9) bad('modifier off the 0.25 grid', { i, type: e.type, label: x.label, value: x.value });
            modsChecked += roll.mods.length;
          }
          if (e.roll && e.vs && e.margin != null && Math.abs(Math.abs(e.margin) - Math.abs(e.roll.total - e.vs.total)) > 0.021) bad('margin mismatch', { i, type: e.type });
          if (typeof e.text !== 'string' || !e.text) bad('missing text', { i, type: e.type });
        }
        // rotation legality: without substitutions, non-libero players either hold position or (after their sideout) move one place
        if (prev && !subbed) {
          for (const t of [0, 1]) {
            const rotated = prev.winner === t && prev.servingTeam !== t;
            for (const id of r.court[t]) {
              if (pos[t].get(id) === 'Li') continue;
              const before = prev.court[t].indexOf(id);
              if (before < 0) continue;
              const after = r.court[t].indexOf(id);
              if (after !== (rotated ? (before + 5) % 6 : before)) bad('rotation order', { i, set: set.n, rally: r.n, id });
            }
            if (r.servingTeam !== prev.winner) bad('wrong team serving', { i });
          }
        }
        prev = r;
      }
      subsMax = Math.max(subsMax, ...subs);
      toMax = Math.max(toMax, ...tos);
      if (subs.some(x => x > 6)) bad('more than 6 substitutions in a set', { i });
      if (tos.some(x => x > 2)) bad('more than 2 timeouts in a set', { i });
      if (sc[0] !== set.score[0] || sc[1] !== set.score[1]) bad('set score mismatch', { i });
      const hi = Math.max(...sc), lo = Math.min(...sc);
      if (hi < target || hi - lo < 2 || (hi > target && hi - lo !== 2)) bad('set end condition', { i, sc });
    }
  }
  // runtime
  const [ta, tb] = mk(1);
  let t0 = performance.now();
  for (let i = 0; i < 300; i++) simulateMatch(ta, tb, { seed: 'rt' + i, bestOf: 3 });
  const msLog = (performance.now() - t0) / 300;
  t0 = performance.now();
  for (let i = 0; i < 1500; i++) simulateMatch(ta, tb, { seed: 'rt' + i, bestOf: 3, log: false });
  const msLite = (performance.now() - t0) / 1500;
  out.E6 = { deterministic, differentSeedDiffers: seedMatters, logFalseGivesSameResultAndBox: liteMatches, legalityMatches: matches, bestOf5Matches: bo5, rallies, events, checksReconstructed: checks, modifiersOnGrid: modsChecked, violations: viol,
    maxNetCrossings: maxCross, ralliesHittingTheCap: capped, maxSubsInASet: subsMax, maxTimeoutsInASet: toMax,
    msPerBo3WithLog: +msLog.toFixed(2), msPerBo3BoxOnly: +msLite.toFixed(2), avgBo3LogKB: +(bytes / (matches - bo5) / 1024).toFixed(0) };
  log(JSON.stringify(out.E6, null, 1));
}

out.runtimeSeconds = +((Date.now() - t00) / 1000).toFixed(1);
const dir = join(dirname(fileURLToPath(import.meta.url)), 'out');
mkdirSync(dir, { recursive: true });
const file = join(dir, 'experiments.json');
const merged = only && existsSync(file) ? { ...JSON.parse(readFileSync(file, 'utf8')), ...out } : out;
writeFileSync(file, JSON.stringify(merged, null, 1));
log(`\nwrote out/experiments.json in ${out.runtimeSeconds}s`);
