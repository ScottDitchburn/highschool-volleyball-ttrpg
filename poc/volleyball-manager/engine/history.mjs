// Match history display layer. Turns an engine match log into rows with a short form
// (team, action, player, detail, result) and an expanded form (the checks that resolved it).
// Never parses the engine's `text` strings; every number is the engine's own d20 value.
import { PARAMS } from './params.mjs';

const ROUTE = { 'high-outside': 'high left', 'high-right': 'high right', go: 'fast left', 'fast-right': 'fast right', 'cut-in': 'cut-in', A: 'A quick', B: 'B quick', C: 'C quick',
  slide: 'slide', minus: 'minus-tempo quick', pipe: 'pipe', bic: 'bic', D: 'back-row right', dump: 'setter dump', overpass: 'overpass' };
const SERVE = { float: 'float', 'jump-float': 'jump float', jump: 'jump serve' };
const BLOCK_SIZE = { 1: 'solo block', 2: 'double block', 3: 'triple block' };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const titleAbility = id => id.replace(/-(ws|mb)$/, '').split('-').map(cap).join(' ') + ' (ability)';
const SERVING = { power: 'power', short: 'short', target: 'targeted' };
const RECV = { deep: ['power', 'short'], forward: ['short', 'target'], shield: ['target', 'power'] };
const OFFENCE = { quick: 'quicks', wide: 'a wide offence', combo: 'combination plays' };
const BLOCK_PLAN = { commit: ['quick', 'combo'], spread: ['wide', 'quick'], bunch: ['combo', 'wide'] };
const PLAN_WORD = { offencePlan: 'Offence', blockPlan: 'Block', servePlan: 'Serve', receivePlan: 'Receive' };

const FIXED = {
  'jump float': 'Jump float', 'jump serve': 'Jump serve', float: 'Float serve', 'safe serve': 'Safe serving', 'aggressive serve': 'Power serving', 'normal serve': 'Normal serving',
  'iced by timeout': 'Iced by the timeout', fatigue: 'Tired', clutch: 'Clutch', seam: 'Served into the seam', 'two-passer coverage': 'Two-passer shield: more court to cover',
  'quick off a + pass': 'Quick set off a less-than-perfect pass', 'stretched (athletic)': 'Setter stretching (Athletic Setting)', 'emergency bump set': 'Emergency bump set',
  'height: less ground to cover': 'Tall middle: closes faster', 'route variety': 'Variety of set options', 'poor set': 'Poor set', 'perfect set': 'Perfect set',
  'out of system': 'Off a poor pass', 'back-row attack': 'Back-row attack', 'passed first': 'Took the first contact', 'overpass on top of the net': 'Overpass sitting on the net',
  'block base': 'Block base', 'height at the net': 'Tall blocker against a quick', 'tall middle closing': 'Tall middle joining the block', 'late close': 'Last blocker late',
  'well formed': 'Block well set', 'soft block touch': 'Slowed by the block', deflected: 'Deflected by the block', 'open net': 'No block up', 'long rally': 'Long rally', 'transition swing': 'Counter-attack off a dig: less pace',
  'dig base': 'Dig base', 'block channels the hit': 'Block funnels the hit', 'stuff depth': 'How hard it was stuffed', 'guess: right': 'Guess Blocking: guessed right',
  'guess: wrong': 'Guess Blocking: guessed wrong', spin: 'Flexibility: spin', 'midair rotation': 'Flexibility: midair rotation', aura: 'Aura (ability)', antagonize: 'Antagonized (ability)', 'tip shot': 'Tip: soft ball', 'dump shot': 'Dump: soft ball', 'fast tempo': 'Fast-tempo tactic', 'high tempo': 'High-ball tactic',
};

// The engine reuses labels, so a name depends on the check it sits in and on its sign.
function modName(label, value, where) {
  let m;
  if (FIXED[label]) return FIXED[label];
  if ((m = label.match(/^(\d) threats?$/))) return `${m[1]} hitter${m[1] === '1' ? '' : 's'} to watch`;
  if ((m = label.match(/^combo: (.+)$/))) return `Combination play: ${m[1]}`;
  if ((m = label.match(/^(deep|forward|shield) formation$/))) return `${cap(m[1])} formation: ${value > 0 ? 'right call against' : 'caught by'} ${SERVING[RECV[m[1]][value > 0 ? 0 : 1]]} serving`;
  if ((m = label.match(/^(commit|spread|bunch) block$/))) return `${cap(m[1])} block: ${value > 0 ? 'right call against' : 'caught by'} ${OFFENCE[BLOCK_PLAN[m[1]][value > 0 ? 0 : 1]]}`;
  if ((m = label.match(/^(quick|wide|combo) offence$/))) return `Opponent's plan: ${OFFENCE[m[1]]}`;
  if ((m = label.match(/^facing (\w+) serving$/))) return `Facing ${SERVING[m[1]] || m[1]} serving`;
  if ((m = label.match(/^pass ([#+!-])$/))) return `Off a ${{ '#': 'perfect', '+': 'good', '!': 'medium', '-': 'poor' }[m[1]]} pass`;
  if ((m = label.match(/^(\d) blockers$/))) return cap(BLOCK_SIZE[m[1]] || `${m[1]} blockers`);
  if (where === 'difficulty' && ROUTE[label]) return `Set type: ${ROUTE[label]}`;
  if (label === 'quick tempo' || label === '1st tempo') return where === 'block' ? 'Quick attack: less time to set the block' : where === 'heat' ? 'Quick attack: less time to react' : 'Quick set';
  if (label === '2nd tempo') return where === 'block' ? 'Fast attack: less time to set the block' : where === 'heat' ? 'Fast attack: less time to react' : 'Fast set';
  if (label === 'Power') return where === 'serve' ? "Server's Power" : "Hitter's Power";
  if (label === 'Speed') return "Digger's Speed";
  if (label === 'reach') return value >= 0 ? 'Reach over the block' : 'Out-reached by the block';
  if (label === 'angle shot') return where === 'heat' ? 'Angle shot: less pace' : 'Angle shot';
  if (label === 'tool shot') return where === 'heat' ? 'Tool shot: less pace' : value >= 0 ? 'Tool shot' : 'Tool shot, untrained';
  if (/ tempo offence$/.test(label)) return cap(label.replace(' offence', ' tactic'));
  if (/^[a-z]+(-[a-z]+)+$/.test(label)) return titleAbility(label);
  return cap(label);
}

const RESULT = {
  receive: { perfect: ['Perfect', 'good'], good: ['Good', 'good'], medium: ['Medium', 'neutral'], poor: ['Poor', 'bad'], overpass: ['Overpass', 'bad'], overpass_tight: ['Overpass, tight', 'bad'], shank: ['Shanked', 'bad', true], ace: ['Aced', 'bad', true] },
  set: { perfect: ['Perfect', 'good'], ok: ['Good', 'neutral'], poor: ['Poor', 'bad'], ball_handling_error: ['Handling error', 'bad', true] },
  block: { stuff: ['Stuff', 'good'], soft_touch: ['Soft touch', 'good'], deflection: ['Touch', 'neutral'], tool: ['Tooled', 'bad', true], clean: ['Beaten', 'bad'] },
  dig: { perfect: ['Perfect', 'good'], good: ['Good', 'good'], medium: ['Medium', 'neutral'], poor: ['Poor', 'bad'], overdig: ['Overdig', 'bad'], kill: ['No dig', 'bad', true] },
  cover: { covered: ['Covered', 'good'], not_covered: ['Not covered', 'bad', true] },
};
const POINT = { ace: 'Ace', reception_error: 'Ace', serve_error: 'Serve fault', kill: 'Kill', stuff_block: 'Stuff block', attack_error: 'Attack error', ball_handling: 'Handling error', rally_cap: 'Rally replayed (length limit)' };

const f1 = x => (Math.round(x * 10) / 10).toFixed(1);
const sg = x => (Math.round(x * 10) === 0 ? '0.0' : (x > 0 ? '+' : '') + f1(x));
const trim = x => String(Math.round(x * 100) / 100);

export function buildHistory(match, opts = {}) {
  const P = opts.params || PARAMS;
  const sides = P.dice.sides || 20;

  const codes = teamCodes(match.teams.map(t => t.name));
  const players = new Map();
  match.teams.forEach((t, ti) => {
    for (const p of t.players) {
      const [family, given] = p.name.split(' ');
      const all = match.teams.flatMap(x => x.players).filter(q => q.name.split(' ')[0] === family);
      players.set(p.id, { ...p, team: ti, label: `#${p.number} ${family}${all.length > 1 && given ? ' ' + given[0] + '.' : ''}` });
    }
  });
  const nm = id => players.get(id)?.label ?? '?';
  const score = s => `${codes[0]} ${s[0]}-${s[1]} ${codes[1]}`;

  const mods = (list, where) => list.filter(m => Math.round(m.value * 10) !== 0).map(m => `${sg(m.value)} ${modName(m.label, m.value, where)}`);
  const who = (id, ti) => `${nm(id)} (${codes[ti]})`;
  // One side of a check: who rolled, the two d20 faces, the stat, named modifiers, the total.
  const part = (r, whoText, statLabel, where, role) => ({ who: whoText, role: role || statLabel, dice: r.dice.slice(), kept: Math.max(...r.dice), statLabel, stat: trim(r.statValue), mods: mods(r.mods, where), total: f1(r.total) });
  // Fault / error test for a serve or attack: where the line sits and what was measured against it.
  const riskOf = (e, line, stat, word, lead) => {
    const kept = Math.max(...e.roll.dice), failed = e.outcome === (word === 'Fault' ? 'fault' : 'error');
    const value = kept + e.roll.statValue, what = `d20 + ${stat}`, hi = Math.max(sides + 5, Math.ceil(value));
    return { word, failed, cap: what, value, valueLabel: f1(value), edge: line, edgeLabel: f1(line), lo: 1, hi, loLabel: '1', hiLabel: String(hi), none: false, label: `${lead}${word.toLowerCase()} when ${what} is ${f1(line)} or less` };
  };
  const bands = (list, on) => list.map(([name, from, key]) => ({ name, from: from == null ? null : Math.round(from * 10) / 10, on: key === on }));

  const B = P.receive, L = v => -v;
  const receiveBands = on => bands([['Perfect', L(B.good), 'perfect'], ['Good', L(B.medium), 'good'], ['Medium', L(B.poor), 'medium'], ['Poor', L(B.over), 'poor'],
    ['Overpass', L(B.shank), 'overpass'], ['Shanked', L(B.ace), 'shank'], ['Aced', null, 'ace']], on === 'overpass_tight' ? 'overpass' : on);
  const setBands = on => bands([['Perfect', P.set.perfectAt, 'perfect'], ['Good', P.set.okAt, 'ok'], ['Poor', null, 'poor']], on);
  const Bk = P.block;
  const blockBands = on => bands([['Stuff', -Bk.stuffAt, 'stuff'], ['Soft touch', -Bk.softAt, 'soft_touch'], ['Touch', -Bk.cleanAt, 'deflection'], ['Beaten', null, 'clean']], on === 'tool' ? 'deflection' : on);
  const Dg = P.dig.bands, Ld = v => -v;
  const digBands = on => bands([['Perfect', Ld(Dg.good), 'perfect'], ['Good', Ld(Dg.medium), 'good'], ['Medium', Ld(Dg.poor), 'medium'], ['Poor', Ld(Dg.over), 'poor'], ['Overdig', Ld(Dg.kill), 'overdig'], ['No dig', null, 'kill']], on);
  const coverBands = on => bands([['Covered', 0, 'covered'], ['Not covered', null, 'not_covered']], on);
  const readBands = (th, n) => {
    const list = [];
    for (let k = 3; k >= 1; k--) if (th[k - 1] <= 50) list.push([`${k} blocker${k > 1 ? 's' : ''}`, th[k - 1] < -50 ? null : th[k - 1], k]);
    if (th[0] > -50) list.push(['Open net', null, 0]);
    return bands(list, n);
  };

  const sets = match.sets.map(set => {
    const rallies = set.rallies.map((r, ri) => {
      const notes = [], rows = [];
      let lastSet = null, lastAttack = null, lastRead = null, lastBlock = null, server = null;
      const ev = r.events;
      const next = (i, types) => { for (let j = i + 1; j < ev.length; j++) { if (types.includes(ev[j].type)) return ev[j]; if (['attack', 'set', 'serve'].includes(ev[j].type)) return null; } return null; };
      const playerOf = e => (e ? who(e.player, e.team) : '');

      const difficulty = vs => {
        return { who: 'Difficulty', role: 'fixed target', dice: null, base: f1(vs.total - vs.mods.reduce((s, m) => s + m.value, 0)), mods: mods(vs.mods, 'difficulty'), total: f1(vs.total) };
      };
      const res = (type, e) => RESULT[type][e.outcome] || [cap(String(e.outcome)), 'neutral'];
      const cReceive = e => ({ name: 'Receive', result: res('receive', e)[0], tone: res('receive', e)[1], roll: part(e.roll, who(e.player, e.team), 'Pass', 'receive'),
        against: part(e.vs, playerOf(server), 'Serve', 'serve'), margin: e.margin, bands: receiveBands(e.outcome) });
      const cServe = e => {
        return { name: 'Serve', result: e.outcome === 'fault' ? 'Fault' : 'In', tone: e.outcome === 'fault' ? 'bad' : 'neutral', roll: part(e.roll, who(e.player, e.team), 'Serve', 'serve'), against: null, margin: null,
          risk: riskOf(e, e.faultAt, 'Serve', 'Fault', cap(SERVE[e.serveType]) + ': '),
          note: e.outcome === 'fault' ? '' : `Serve carried forward${e.targetMode === 'weakest' ? ', aimed at their weakest passer' : e.targetMode === 'unaimed' ? ', not aimed' : ''}.` };
      };
      const cSet = e => {
        const by = new Map();
        for (const o of e.liveOptions) (by.get(o.player) ?? by.set(o.player, { back: o.backRow, routes: [] }).get(o.player)).routes.push(ROUTE[o.route] + (o.player === e.chosen.player && o.route === e.chosen.route ? ' (chosen)' : ''));
        const why = e.emergency ? 'Emergency set: high balls only' : e.effectiveGrade <= 1 ? 'Poor pass: high balls only' : e.effectiveGrade === 2 ? 'Medium pass: no quicks' : '';
        const options = [`Hitters available: ${by.size} (${e.liveOptions.length} set option${e.liveOptions.length === 1 ? '' : 's'})${why ? '. ' + why : ''}${e.athleticUpgrade ? '. Athletic Setting: played as a better pass' : ''}`,
          ...[...by].map(([id, o]) => `${nm(id)}${o.back ? ' (back row)' : ''}: ${o.routes.join(', ')}`)];
        return { name: 'Set', result: res('set', e)[0], tone: res('set', e)[1], options, roll: part(e.roll, who(e.player, e.team), 'Set', 'set'), against: difficulty(e.vs), margin: e.margin, bands: setBands(e.outcome) };
      };
      const cRead = e => {
        const n = e.blockerCount;
        const word = (n ? `${n} blocker${n > 1 ? 's' : ''}` : 'Open net') + (n ? (e.late ? ', last one late' : e.wellFormed ? ', well set' : '') : '') + (e.doubleJump ? ', second jump' : '') + (e.standingBlock ? ', standing block' : '') + (e.middleHeld ? '; middle held' : '');
        return { name: 'Block read', result: word, tone: 'neutral', roll: part(e.roll, who(e.player, e.team), 'Read', 'read', 'Read (IQ and Speed average)'),
          against: part(e.vs, playerOf(lastSet) || 'Setter', 'Deception', 'disguise', 'Disguise (Set and IQ average)'), margin: e.margin, bands: readBands(e.thresholds, n),
          note: n ? `Blockers: ${e.blockers.map(nm).join(', ')}.` : '' };
      };
      const cAttack = e => {
        const stat = e.shot === 'dump' ? 'Set' : 'Spike';
        return { name: 'Attack', result: e.outcome === 'error' ? 'Error' : 'In', tone: e.outcome === 'error' ? 'bad' : 'neutral', roll: part(e.roll, who(e.player, e.team), e.shot === 'dump' ? 'Set' : 'Spike', 'attack'), against: null, margin: null,
          risk: riskOf(e, e.errorAt, stat, 'Error', 'Hitting '),
          note: e.outcome === 'error' ? '' : 'Attack carried forward to the block and the dig.' };
      };
      const cBlock = e => ({ name: 'Block', result: res('block', e)[0], tone: res('block', e)[1], roll: part(e.roll, who(e.player, e.team), 'Block', 'block', `Block, ${BLOCK_SIZE[e.blockers.length]}`),
        against: part(e.vs, playerOf(lastAttack), e.vs.stat === 'Set' ? 'Set' : 'Spike', 'attack', 'Attack'), margin: e.margin, bands: blockBands(e.outcome) });
      const cDig = e => {
        const base = lastAttack ? lastAttack.roll : null;
        const p = part(e.vs, playerOf(lastAttack), e.vs.stat === 'Set' ? 'Set' : 'Spike', 'attack', 'Attack at the digger');
        if (base) p.mods = [...mods(base.mods, 'attack'), ...mods(e.vs.mods.slice(base.mods.length), 'heat')];
        return { name: 'Dig', result: res('dig', e)[0], tone: res('dig', e)[1], roll: part(e.roll, who(e.player, e.team), 'Dig', 'dig'), against: p, margin: e.margin, bands: digBands(e.outcome) };
      };
      const cCover = e => ({ name: 'Cover', result: res('cover', e)[0], tone: res('cover', e)[1], roll: part(e.roll, who(e.player, e.team), 'Dig', 'cover', 'Cover (Dig)'), against: difficulty(e.vs), margin: e.margin, bands: coverBands(e.outcome) });
      const row = (e, action, detail, result, tone, final, checks) => rows.push({ team: e.team, code: codes[e.team], action, player: e.player ? nm(e.player) : '', detail, result, tone, final: !!final, checks: checks || [] });

      ev.forEach((e, i) => {
        if (e.type === 'rotation') notes.push(`${codes[e.team]} rotate.`);
        else if (e.type === 'momentum') row(e, 'Momentum', `1d${e.die} rolled ${e.face}: ${e.delta ? `${e.stats.join(' and ')} ${e.delta > 0 ? '+' : ''}${trim(e.delta)} for the match` : 'no change'}`, e.delta > 0 ? 'Up' : e.delta < 0 ? 'Down' : 'No change', e.delta > 0 ? 'good' : e.delta < 0 ? 'bad' : 'neutral');
        else if (e.type === 'antagonize') row(e, 'Antagonize', `${nm(e.target)}: ${e.stat} ${trim(P.abilities.antagonize.penalty)} against him`, '', 'neutral');
        else if (e.type === 'plans') row(e, 'Game plan', e.changes.map(c => `${PLAN_WORD[c.plan]} ${c.from} to ${c.to}${c.reason === 'counter' ? ` (answers their ${c.answers})` : ''}`).join('; '), `Set ${e.set}`, 'neutral');
        else if (e.type === 'libero_swap') notes.push(e.outcome === 'libero_in' ? `${codes[e.team]} libero ${nm(e.in)} on for ${nm(e.out)}.` : `${codes[e.team]} ${nm(e.in)} back on for libero ${nm(e.out)}.`);
        else if (e.type === 'timeout') {
          let run = 0;
          for (let k = ri - 1; k >= 0 && set.rallies[k].winner !== e.team; k--) run++;
          row(e, 'Timeout', run > 1 ? `${codes[1 - e.team]} on a ${run}-point run` : '', '', 'neutral');
        } else if (e.type === 'substitution') row(e, 'Sub', `in for ${nm(e.out)} (${String(e.reason).replace(/_/g, ' ')})`, '', 'neutral');
        else if (e.type === 'serve') {
          server = e;
          const rec = next(i, ['receive']);
          const ace = rec && (rec.outcome === 'ace' || rec.outcome === 'shank');
          const iced = e.roll.mods.some(m => m.label === 'iced by timeout');
          row(e, 'Serve', `${SERVE[e.serveType]}${e.outcome === 'fault' ? '' : ' at ' + nm(e.target)}${iced ? ', iced' : ''}`, e.outcome === 'fault' ? 'Fault' : ace ? 'Ace' : 'In', e.outcome === 'fault' ? 'bad' : ace ? 'good' : 'neutral', e.outcome === 'fault' || ace, [cServe(e)]);
        } else if (e.type === 'receive') {
          const [res, tone, fin] = RESULT.receive[e.outcome];
          row(e, 'Pass', '', res + (e.far ? ', off the net' : ''), tone, fin, [cReceive(e)]);
        } else if (e.type === 'set') {
          lastSet = e;
          // a setter dump has no set check: the attack row that follows carries the dice
          if (!e.roll) row(e, 'Set', 'keeps it and attacks on the second touch', 'Dump', 'neutral');
          else {
            const [res, tone, fin] = RESULT.set[e.outcome] || [cap(e.outcome), 'neutral'];
            row(e, 'Set', `${e.emergency ? 'emergency, ' : ''}${ROUTE[e.chosen.route]} to ${nm(e.chosen.player)}`, res, tone, fin, [cSet(e)]);
          }
        } else if (e.type === 'block_read') lastRead = e;
        else if (e.type === 'attack') {
          const read = lastRead;
          lastRead = null;
          lastAttack = e;
          const blk = next(i, ['block']), dig = next(i, ['dig']), cov = next(i, ['cover']);
          let res = 'In', tone = 'neutral', fin = false;
          if (e.outcome === 'error') [res, tone, fin] = ['Error', 'bad', true];
          else if (blk && blk.outcome === 'tool') [res, tone, fin] = ['Tool kill', 'good', true];
          else if (blk && blk.outcome === 'stuff') [res, tone, fin] = cov && cov.outcome === 'covered' ? ['Blocked, covered', 'neutral', false] : ['Stuffed', 'bad', true];
          else if (dig && dig.outcome === 'kill') [res, tone, fin] = ['Kill', 'good', true];
          else if (dig && dig.outcome === 'overdig') [res, tone] = ['Dug, back over', 'good'];
          else if (dig) [res, tone] = ['Dug', 'neutral'];
          const checks = [];
          if (read) checks.push(cRead(read));
          checks.push(cAttack(e));
          if (e.outcome !== 'error') {
            if (blk && blk.outcome === 'clean') checks.push(cBlock(blk));
            if (dig && dig.outcome === 'kill') checks.push(cDig(dig));
          }
          const n = e.blockersFaced;
          row(e, 'Attack', `${e.route === 'overpass' ? 'overpass, ' : ''}${e.shot}, ${n ? `vs ${n} blocker${n > 1 ? 's' : ''}` : 'open net'}`, res, tone, fin, checks);
        } else if (e.type === 'block') {
          lastBlock = e;
          if (e.outcome === 'clean') return;
          const cov = next(i, ['cover']);
          const [res, tone, fin] = RESULT.block[e.outcome];
          const covered = cov && cov.outcome === 'covered';
          const checks = [cBlock(e)];
          if (cov && !covered) checks.push(cCover(cov));
          row(e, 'Block', BLOCK_SIZE[e.blockers.length], e.outcome === 'stuff' && covered ? 'Stuff, covered' : res, tone, fin || (e.outcome === 'stuff' && !covered), checks);
        } else if (e.type === 'dig') {
          if (e.outcome === 'kill') return;
          const [res, tone] = RESULT.dig[e.outcome];
          const touched = lastBlock && ev.indexOf(lastBlock) > ev.indexOf(lastAttack) && (lastBlock.outcome === 'soft_touch' || lastBlock.outcome === 'deflection');
          row(e, 'Dig', touched ? 'off the block' : '', res + (e.far ? ', off the net' : ''), tone, false, [cDig(e)]);
        } else if (e.type === 'cover') {
          if (e.outcome === 'covered') row(e, 'Cover', '', 'Covered', 'good', false, [cCover(e)]);
        } else if (e.type === 'freeball') row(e, 'Free ball', lastSet && lastSet.outcome === 'poor' ? 'set drifted, no swing' : 'no swing available', 'Free ball', 'neutral');
      });

      const credit = { ace: server, reception_error: server, serve_error: server, kill: lastAttack, attack_error: lastAttack, stuff_block: lastBlock, ball_handling: lastSet }[r.reason];
      let word = POINT[r.reason] || cap(String(r.reason).replace(/_/g, ' '));
      if (r.reason === 'kill' && lastAttack) word = lastAttack.route === 'overpass' ? 'Overpass kill' : lastBlock && lastBlock.outcome === 'tool' && ev.indexOf(lastBlock) > ev.indexOf(lastAttack) ? 'Tool kill' : 'Kill';
      return {
        n: r.n, serving: r.servingTeam, winner: r.winner,
        header: `Rally ${r.n} | ${score(r.scoreBefore)} | ${codes[r.servingTeam]} serving${server ? ', ' + nm(server.player) : ''}`,
        notes: notes.join(' '), rows,
        point: `Point ${codes[r.winner]} | ${word}${credit ? ', ' + nm(credit.player) : ''} | ${score(r.scoreAfter)}`,
        length: `${r.netCrossings} net crossing${r.netCrossings === 1 ? '' : 's'}, ${r.contacts} contact${r.contacts === 1 ? '' : 's'}`,
      };
    });
    return { n: set.n, score: set.score, winner: set.winner, rallies };
  });
  return { teams: match.teams.map((t, i) => ({ name: t.name, code: codes[i] })), result: match.result, sets };
}

function teamCodes(names) {
  const code = n => n.replace(/[^A-Za-z ]/g, '').split(' ')[0].slice(0, 3).toUpperCase();
  const c = names.map(code);
  if (c[0] === c[1]) c[1] = c[1].slice(0, 2) + '2';
  return c;
}

const partText = p => (p.dice ? `${p.who}  d20 [${p.dice.join(', ')}] keep ${p.kept}  + ${p.statLabel} ${p.stat}` : `${p.who}  base ${p.base}`) + p.mods.map(x => '  ' + x).join('') + `  = ${p.total}`;

export function renderRow(row) {
  return [row.code.padEnd(4), row.action.padEnd(10), row.player.padEnd(18), (row.detail || '').padEnd(34), row.result].join(' ').trimEnd();
}

export function renderText(history, { expanded = false } = {}) {
  const out = [];
  for (const s of history.sets) {
    out.push(`Set ${s.n}: ${history.teams[0].code} ${s.score[0]}-${s.score[1]} ${history.teams[1].code}`, '');
    for (const r of s.rallies) {
      out.push(r.header);
      if (r.notes) out.push('  ' + r.notes);
      for (const row of r.rows) {
        out.push(renderRow(row));
        if (!expanded) continue;
        for (const c of row.checks) {
          for (const o of c.options || []) out.push('      ' + o);
          out.push(`    ${c.name}: ${c.result}`);
          out.push(`      Roll     ${partText(c.roll)}`);
          if (c.against) out.push(`      Against  ${partText(c.against)}`);
          if (c.margin != null) out.push(`      Margin   ${sg(c.margin)}`);
          if (c.risk) out.push(`      Risk     ${c.risk.label}; ${c.risk.cap} ${c.risk.valueLabel}${c.risk.failed ? ': ' + c.risk.word.toLowerCase() : ''}`);
          if (c.bands) out.push(`      Bands    ${c.bands.map(b => { const t = b.from == null ? b.name : `${b.name} from ${sg(b.from)}`; return b.on ? `[${t}]` : t; }).join(' | ')}`);
          if (c.note) out.push(`      Note     ${c.note}`);
        }
      }
      out.push(r.point + (expanded ? ` | ${r.length}` : ''), '');
    }
  }
  return out.join('\n');
}
