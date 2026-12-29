// Builds volleyball-manager-proposal.html from the template plus real POC output.
// Every number on the page comes from the result files read here, so re-running the labs and
// then this script keeps the page in step with the engine.
import fs from 'node:fs';
import { PARAMS } from '../engine/params.mjs';
import { ABILITIES } from '../engine/abilities.mjs';
import { buildHistory } from '../engine/history.mjs';
import { HISTORY_CSS, HISTORY_JS } from './history-view.mjs';

const here = new URL('.', import.meta.url);
const read = p => JSON.parse(fs.readFileSync(new URL(p, here), 'utf8'));
const pool = read('../builder/out/user-pool.json');
const schools = read('../builder/out/schools.json').schools;
const match = read('./out/example-match.json');
const cal = read('../engine/out/calibration.json');
const exp = read('../engine/out/experiments.json');
const dice = read('./out/dice.json');
const errors = read('./out/errors.json');
const height = read('./out/height.json');
const retest = read('./out/retest.json');
const rps = read('./out/rps/final.json');
const rpsSchools = read('./out/rps/schools.json');
const variation = read('./out/rps/variation.json');
const quality = read('../builder/out/quality-report.json');

// ---- rules (the engine's own numbers: everything is in d20 points) ---------------------------
const P = PARAMS, S = P.dice.sides;
const d = v => Math.round(v * 100) / 100;
const sg = v => (v > 0 ? '+' : '') + v;
const ds = v => sg(d(v));
const serveLine = v => v;
const A = ABILITIES, js = A['jump-serve'].serve, jf = A['jump-float-serve'].serve;
const tiers = (arr, f) => { const out = []; for (let t = 1; t < arr.length; t++) { const v = f(arr[t]); const last = out[out.length - 1]; if (last && last.v === v) last.to = t; else out.push({ from: t, to: t, v }); } return out; };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
const tierText = list => list.map(x => `${x.from === x.to ? ROMAN[x.from] : ROMAN[x.from] + ' to ' + ROMAN[x.to]}: ${x.v}`).join(', ');
const bt = arr => arr.slice(1).map((v, i) => `${ROMAN[i + 1]} ${ds(v)}`).join(', ');
const combos = A.playcalling.combos.slice(1).map(c => ds(c.bonus)).join(' / ');
const rules = {
  sides: S,
  serveLines: [
    ['Standing float (everyone)', P.serve.float.faultLine, 'float', 0],
    ...tiers(jf.faultLineByTier, serveLine).map(x => [`Jump Float Serve ${x.from === x.to ? ROMAN[x.from] : ROMAN[x.from] + ' to ' + ROMAN[x.to]}`, x.v, 'jump-float', x.to]),
    ...tiers(js.faultLineByTier, serveLine).map(x => [`Jump Serve ${x.from === x.to ? ROMAN[x.from] : ROMAN[x.from] + ' to ' + ROMAN[x.to]}`, x.v, 'jump', x.to]),
  ],
  attackLines: { perfect: P.attack.errorLine.perfect, ok: P.attack.errorLine.ok, poor: P.attack.errorLine.poor, angleShift: P.shots.angle.errorLine, tipShift: P.shots.tip.errorLine },
  deception: {
    options: [1, 2, 3, 4, 5].map(n => ds(P.deception.options[n])), varietyPerRoute: ds(P.deception.varietyPerRoute), varietyCap: ds(P.deception.varietyCap),
    tempo: [0, 1, 2, 3].map(t => ds(P.deception.tempo[t])), poorSet: ds(P.deception.poorSet), perfectSet: ds(P.deception.perfectSet), settingForm: ds(A['setting-form'].deceptionByTier[1]), combos,
  },
  plans: { block: { quick: d(P.plans.block.quick), wide: d(P.plans.block.wide), combo: d(P.plans.block.combo) }, receive: d(P.plans.receive.hit), shieldPenalty: d(P.plans.shield.penalty), offenceBias: P.plans.offenceBias },
  height: { blockJump: P.height.blockJump, attackJump: P.height.attackJump, helpJump: P.height.helpJump, quickReachScale: P.height.quickReachScale, wallPer10cm: d(P.height.wallPer10cm), readPer10cm: d(P.height.readPer10cm), wallRefCm: P.height.wallRefCm, wallMax: d(P.height.wallMax), reachPer10cm: d(P.attack.reachPer10cm) },
  abilities: [
    ['Jump Serve (V)', `Unlocks the jump serve. Serve power by tier: ${bt(js.powerByTier)}. Fault line (d20 + Serve at or under) by tier: ${tierText(tiers(js.faultLineByTier, serveLine))}`],
    ['Jump Float Serve (V)', `Unlocks the jump float. Serve power by tier: ${bt(jf.powerByTier)}. Fault line by tier: ${tierText(tiers(jf.faultLineByTier, serveLine))}`],
    ['Route Running MB (IV)', `B quick, C quick, slide, then minus tempo; on quicks by tier: ${bt(A['route-running-mb'].attackByTier)}`],
    ['Route Running WS (IV)', `Fast outside and fast right-side sets, then a cut-in. The fast routes always count as live threats, but the setter calls them less until they are drilled (choice weight by tier: ${A['route-running-ws'].chooseByTier.slice(1).map((v, i) => `${ROMAN[i + 1]} ${ds(v)}`).join(', ')}); on second-tempo attacks by tier: ${bt(A['route-running-ws'].attackByTier)}`],
    ['Backrow Attack (II)', `Pipe and D ball as live threats at ${ds(A['backrow-attack'].attackByTier[1])}; tier II adds the fast pipe and removes the penalty`],
    ['Playcalling (III)', `Combination plays when two fast routes are live: ${combos} disguise (half on a good pass)`],
    ['Setting Form (III)', `Disguise by tier: ${bt(A['setting-form'].deceptionByTier)}`],
    ['Athletic Setting (V)', `${Math.round(A['athletic-setting'].upgradeBase * 100)}% + ${Math.round(A['athletic-setting'].upgradePerTier * 100)}% per tier chance to play a pass as one tier better`],
    ['Setter Dumps (V)', `The front-row setter becomes a threat and dumps more often at higher tiers; on the dump by tier: ${bt(A['setter-dumps'].attackByTier)}`],
    ['Emergency Setting (IV)', `When a non-setter has to set, by tier: ${bt(A['emergency-setting'].setByTier)}. From tier ${ROMAN[A['emergency-setting'].gradeByTier.indexOf(2)]} the emergency set runs the medium-pass options (fast pins, pipe, D ball) instead of one high ball`],
    ['Read Block (V)', `Block read by tier: ${bt(A['read-block'].readByTier)}`],
    ['Guess Blocking', `A gamble on where the set goes whenever the disguise total is ${ds(A['guess-blocking'].useAtDeception)} or more: right ${Math.round(A['guess-blocking'].rightChance * 100)}% of the time for ${ds(A['guess-blocking'].hit)}, otherwise ${ds(A['guess-blocking'].miss)} on the read`],
    ['Double Jump (III)', 'A middle who jumped with the quick still joins the block, late, and can make it a triple: on high balls (I), also 2nd tempo (II), also the bic (III)'],
    ['Swing Block', `Blocking reach uses ${A['swing-block'].verticalShare} of the vertical jump instead of ${A['swing-block'].baseVerticalShare} (as the rules state), and a blocker who travels to join the block keeps ${Math.round(A['swing-block'].travelJump * 100)}% of the jump instead of ${Math.round(P.height.helpJump * 100)}%; the swing approach costs ${ds(A['swing-block'].quickRead)} on reading quicks`],
    ['Hitting Angles (IV)', `Angle shot, no extra error risk; by tier: ${bt(A['hitting-angles'].attackByTier)}`],
    ['Tooling the Block (V)', `Tool shot by tier: ${bt(A['tooling-the-block'].attackByTier)}; block-out band widened by ${bt(A['tooling-the-block'].bandByTier)}`],
    ['Block Breaker (V)', `Power swings into a late or not well formed block, by tier: ${bt(A['block-breaker'].attackByTier)}`],
    ['Out of System Hitting (IV)', `On poor passes and poor sets, by tier: ${bt(A['out-of-system-hitting'].attackByTier)}`],
    ['Hustle (IV)', `Digs by tier: ${bt(A.hustle.digByTier)}; covering a blocked ball by tier: ${bt(A.hustle.coverByTier)}`],
    ['Form Reading', `${ds(A['form-reading'].dig)} digging power and angle shots`],
    ['Block Follow (IV)', `Covering a stuffed attack, by tier: ${bt(A['block-follow'].coverByTier)}`],
    ['Overhand Pass', `${ds(A['overhand-pass'].receiveVsFloat)} receiving float and jump-float serves`],
    ['Mental Fortitude (V)', `Late in close sets and in long rallies, by tier: ${bt(A['mental-fortitude'].clutchByTier)}`],
    ['Captain Reliability (V)', `Whole team, largest that applies. Long rallies (${P.clutch.longRally}+ crossings): ${bt(A['captain-reliability'].longRallyByTier)}. While the opponent is on a run of ${A['captain-reliability'].runLength}+ points: ${bt(A['captain-reliability'].runByTier)}. Late in close sets: ${bt(A['captain-reliability'].lateByTier)}`],
    ['Left Handed', `${ds(A['left-handed'].rightSide)} from the right side, ${ds(A['left-handed'].leftSide)} from the left, ${ds(A['left-handed'].dump)} on setter dumps; the receiver takes ${ds(-A['left-handed'].serveSpin)} on this player's ${A['left-handed'].serveSpinOn.join(' and ')} serves`],
    ['Momentum Player', `Rolls 1d${A['momentum-player'].die} at the start of each match (shown in the match history): on 3 or 4 both chosen stats ${ds(A['momentum-player'].deltaByFace[3])} for the match, on 1 both ${ds(A['momentum-player'].deltaByFace[1])}, on 2 no change. Without a choice, the two stats the position uses most`],
    ['Antagonize', `One opponent whose IQ is lower (default: their best hitter, on Spike) takes ${ds(A.antagonize.penalty)} on the chosen stat, only on touches against this player: receiving his serve, digging or blocking his attack, hitting into a block he is in`],
    ['Teammate Chemistry', `Two players who name each other: ${ds(A['teammate-chemistry'].bonus)} on a set off the partner's pass or dig, and on an attack off the partner's set. One copy per partner`],
    ['Standing Block', `Needs Double Jump III. On a double jump, or on a quick he would close late, he blocks without jumping: never late, but at standing reach (1.3 x height) instead of jump reach, and ${ds(A['standing-block'].standingClose)} on his block check on those touches`],
    ['Flexibility (2 options)', `Spin: the opponent passing his serve or digging his attack takes ${ds(A.flexibility.spin)}. Midair rotation: ${ds(A.flexibility.rotation)} on his attack against ${A.flexibility.rotationMinBlockers} or more blockers`],
    ['Aura (IV)', `Opponents take ${ds(A.aura.penalty)} receiving his serve and on the block read while he is front row (I), hitting into his block when he is the only blocker (II), blocking or digging his attack (III), hitting into any block he is in (IV)`],
  ],
};

// ---- match ----------------------------------------------------------------------------------
const history = buildHistory(match);
const user = schools.find(s => s.isUser);
let showcase = null;
match.sets.forEach((s, si) => s.rallies.forEach(r => {
  const set = r.events.find(e => e.type === 'set'), types = new Set(r.events.map(e => e.type));
  if (!set || set.team !== 0 || r.winner !== 0 || r.reason !== 'kill' || !['serve', 'receive', 'set', 'block_read', 'attack', 'block', 'dig'].every(t => types.has(t))) return;
  const sc = set.threats * 10 - r.events.length;
  if (!showcase || sc > showcase.sc) showcase = { sc, set: si, rally: r.n };
}));
const slimMatch = {
  meta: { seed: match.meta.seed, pickedFrom: match.meta.pickedFrom, userWinPct: match.meta.userWinPct, rival: match.meta.rival },
  teams: match.teams.map(t => ({ name: t.name, tactics: t.tactics, lineup: t.lineup, players: t.players.map(p => ({ id: p.id, name: p.name, number: p.number, position: p.position, year: p.year, heightCm: p.heightCm })) })),
  sets: match.sets.map(s => ({ n: s.n, score: s.score, flow: s.rallies.map(r => r.scoreBefore[0] + (r.winner === 0 ? 1 : 0) - r.scoreBefore[1] - (r.winner === 1 ? 1 : 0)) })),
  result: match.result,
  box: { match: match.box.match, teams: match.box.teams.map(t => ({ name: t.name, totals: t.totals, derived: t.derived, players: t.players })) },
};
const slimPool = pool.students.map((s, i) => ({
  seed: s.seed, name: s.name, rolls: s.rolls, rating: s.rating, bestAt: s.bestAt, suggested: s.suggestedPosition,
  number: user.team.players[i]?.number,
  builds: {
    [s.autoBuild.position]: { rating: s.autoBuild.rating, stats: s.autoBuild.sim.stats, heightCm: s.autoBuild.sim.heightCm, spikeReachCm: s.autoBuild.sim.spikeReachCm, blockReachCm: s.autoBuild.sim.blockReachCm, abilities: s.autoBuild.sim.abilities, rationale: s.autoBuild.rationale, ap: [s.autoBuild.apSpent, s.autoBuild.apTotal] },
    ...Object.fromEntries(Object.entries(s.otherPositions).map(([k, v]) => [k, { rating: v.rating, stats: v.stats, heightCm: v.heightCm, spikeReachCm: v.spikeReachCm, blockReachCm: v.blockReachCm, abilities: v.abilities }])),
  },
}));

// ---- evidence -------------------------------------------------------------------------------
const m = cal.evenMirror.metrics, sc = cal.evenMirror.scorecard;
const e4 = exp.E4.rows.filter(r => !r.ability.startsWith('(control') && !r.ability.startsWith('yardstick')).map(r => { const [id, tier, , pos] = r.ability.split(' '); return { id, tier: +tier, pos, win: r.winDelta }; });
const combo = exp.E3['full-combo (A) vs two-pin (B), deception ON'], comboOff = exp.E3['full-combo (A) vs two-pin (B), deception OFF'];
const data = {
  rules,
  pool: slimPool,
  match: slimMatch,
  history,
  showcase,
  schools: schools.map(s => ({ name: s.name, archetype: s.archetype, strength: s.strength, isUser: !!s.isUser, rating: s.summary.starterRating, years: s.summary.yearMix, plans: s.team.tactics })),
  cal: {
    n: cal.matchesPerCell, hit: sc.filter(s => s.ok).length, total: sc.length, scorecard: sc, sens: cal.sensitivity,
    serve: m.serve, sideoutByPass: m.sideoutByPass, sideoutPct: m.sideoutPct, killPct: m.attack.killPct, eff: m.attack.eff, blockersFaced: m.attack.byBlockers,
  },
  dice: { n: dice.matchesPerCell, rows: dice.rows.map(r => ({ label: r.label, sides: r.sides, dieSd: r.dieSd, statPointInSd: r.statPointInSd, win25: r.win25, win50: r.win50, targetsHit: r.targetsHit, targets: r.targets, top: r.leagueTop.winPct, bottom: r.leagueBottom.winPct })) },
  errors,
  height: { n: height.matchesPerCell, rows: height.rows.map(({ label, tallMB, tallWS, tallOP, tallS, targetsHit, quickKill, quickBlocked }) => ({ label, tallMB, tallWS, tallOP, tallS, targetsHit, quickKill, quickBlocked })), before: retest.physicalBefore, now: retest.physicalNow },
  rps: { n: rps.n, mirror: rps.results, schools: rpsSchools },
  playbook: { on: combo, off: comboOff },
  serveProfile: exp.serveProfile.rows,
  e4: { rows: e4, yardsticks: exp.E4.rows.filter(r => r.ability.startsWith('yardstick')).map(r => ({ label: r.ability.replace('yardstick: ', ''), win: r.winDelta })), control: exp.E4.rows.find(r => r.ability.startsWith('(control'))?.winDelta },
  e6: exp.E6,
  quality: { seeds: quality.seedsPerPosition, runtimeMs: [Math.round(quality.runtimeMs.fast.mean), Math.round(quality.runtimeMs.full.mean)], legality: quality.legality, importCheck: quality.importCheck,
    perPosition: Object.fromEntries(Object.entries(quality.perPosition).map(([k, v]) => [k, { optimiser: v.fit.optimiser.mean, greedy: v.fit.greedy.mean, naive: v.fit.naive.mean, random: v.fit.random.mean, heightCm: v.heightCm.mean, top: v.abilities.slice(0, 3).map(a => `${a.name} ${Math.round(a.boughtPct)}%`).join(', ') }])) },
  league: { n: retest.matchesPerPairing, rows: retest.league, upsetPct: retest.upsetPct, fixed: retest.leagueFixed, upsetPctFixed: retest.upsetPctFixed, newVsOld: retest.newVsOld },
  variation: { plans: P.plans.ai, screenN: variation.screenN, n: variation.n, schools: variation.schools, rows: variation.rows.map(({ perSchool, ...r }) => r) },
};

const tpl = fs.readFileSync(new URL('./proposal-template.html', here), 'utf8');
const html = tpl.replace('/*__HISTORY_CSS__*/', () => HISTORY_CSS).replace('/*__HISTORY_JS__*/', () => HISTORY_JS).replace('"__DATA__"', () => JSON.stringify(data).replace(/</g, '\\u003c'));
const outPath = new URL('../volleyball-manager-proposal.html', here);
fs.writeFileSync(outPath, html);
console.log('wrote volleyball-manager-proposal.html', (html.length / 1024).toFixed(0) + ' KB');
