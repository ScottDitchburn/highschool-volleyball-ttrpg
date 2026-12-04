// Value of every ability at every tier: one starter owns it, his mirror opposite does not.
// The owning side alternates each match so any home-side bias cancels.
// node ability-tiers.mjs [matches per row] [shard] [shards]   -> out/ability-tiers.<shard>.json
// node ability-tiers.mjs merge                                 -> out/ability-tiers.json
import { writeFileSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { simulateMatch } from './engine.mjs';
import { ABILITIES } from './abilities.mjs';
import { generateTeam, cloneTeam } from './teamgen.mjs';

const dir = new URL('./out/', import.meta.url);
if (process.argv[2] === 'merge') {
  const files = readdirSync(dir).filter(f => /^ability-tiers\.\d+\.json$/.test(f));
  const parts = files.map(f => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
  const rows = parts.flatMap(p => p.rows).sort((a, b) => a.order - b.order);
  writeFileSync(new URL('ability-tiers.json', dir), JSON.stringify({ n: parts[0].n, note: 'Win and point share are for the side that owns the ability (or the stat bump). SE of win% is about 50/sqrt(n).', rows }, null, 1));
  for (const f of files) unlinkSync(new URL(f, dir));
  console.log(`merged ${rows.length} rows`);
  process.exit(0);
}

const n = Number(process.argv[2] || 4000), shard = Number(process.argv[3] || 0), shards = Number(process.argv[4] || 1);
const IDX = { S: 0, WS: 1, MB: 2, OP: 3, Li: 6 };
const list = [['jump-serve', 'WS'], ['jump-float-serve', 'S'], ['read-block', 'MB'], ['guess-blocking', 'MB'], ['double-jump', 'MB'], ['swing-block', 'MB'],
  ['route-running-mb', 'MB'], ['route-running-ws', 'WS'], ['backrow-attack', 'WS'], ['setting-form', 'S'], ['athletic-setting', 'S'], ['emergency-setting', 'Li'],
  ['playcalling', 'S'], ['setter-dumps', 'S'], ['tooling-the-block', 'WS'], ['hitting-angles', 'WS'], ['block-breaker', 'OP'], ['out-of-system-hitting', 'WS'],
  ['hustle', 'Li'], ['block-follow', 'Li'], ['form-reading', 'Li'], ['overhand-pass', 'Li'], ['mental-fortitude', 'WS'], ['captain-reliability', 'S'], ['left-handed', 'OP'],
  ['momentum-player', 'WS'], ['antagonize', 'MB'], ['aura', 'MB']];

const jobs = [{ label: 'control', mod: () => {} }];
// Abilities that need choices or a partner get their own rows; the mirror never owns them.
const special = [
  { id: 'teammate-chemistry', pos: 'S+WS', tier: 1, label: 'teammate-chemistry pair S+WS', mod: own => {
    const s = own.players[IDX.S], w = own.players[IDX.WS];
    s.abilities['teammate-chemistry'] = w.abilities['teammate-chemistry'] = 1;
    s.choices = { 'teammate-chemistry': [w.id] };
    w.choices = { 'teammate-chemistry': [s.id] };
  } },
  { id: 'standing-block', pos: 'MB', tier: 1, label: 'standing-block on MB vs double-jump 3', mod: (own, other) => {
    own.players[IDX.MB].abilities['double-jump'] = other.players[IDX.MB].abilities['double-jump'] = 3;
    own.players[IDX.MB].abilities['standing-block'] = 1;
  } },
  // Generated wings never get backrow-attack II, so nobody runs the bic that Double Jump III covers.
  // Here both teams' starting wings run it; the owner's middle has Double Jump at the tier.
  ...[1, 2, 3].map(tier => ({ id: 'double-jump', pos: 'MB', tier, variant: 'vs back-row quicks', label: `double-jump ${tier} on MB vs bic wings`, mod: (own, other) => {
    for (const t of [own, other]) for (const i of [1, 4]) t.players[i].abilities['backrow-attack'] = 2;
    delete other.players[IDX.MB].abilities['double-jump'];
    own.players[IDX.MB].abilities['double-jump'] = tier;
  } })),
  ...[['spin', 'spin'], ['midair-rotation', 'midair-rotation']].map(([opt, tag]) => ({ id: 'flexibility', pos: 'WS', tier: 1, option: opt, label: `flexibility ${tag} on WS`, mod: own => {
    own.players[IDX.WS].abilities.flexibility = 1;
    own.players[IDX.WS].choices = { flexibility: [opt] };
  } })),
  { id: 'flexibility', pos: 'WS', tier: 1, option: 'midair-rotation', variant: 'halve reach advantage', label: 'flexibility rotation (alt: half reach deficit) on WS',
    params: { abilities: { flexibility: { rotation: 0, rotationReachShare: 0.5 } } }, mod: own => {
      own.players[IDX.WS].abilities.flexibility = 1;
      own.players[IDX.WS].choices = { flexibility: ['midair-rotation'] };
    } },
];
for (const [id, pos] of list) for (let tier = 1; tier <= ABILITIES[id].maxTier; tier++) {
  jobs.push({ id, pos, tier, label: `${id} ${tier} on ${pos}`, mod: (own, other) => {
    const po = own.players[IDX[pos]], px = other.players[IDX[pos]];
    if (id === 'captain-reliability') for (const t of [own, other]) for (const p of t.players) delete p.abilities[id];
    if (id.includes('serve')) for (const p of [po, px]) { delete p.abilities['jump-serve']; delete p.abilities['jump-float-serve']; }
    if (id === 'route-running-mb') for (const t of [own, other]) t.players[0].stats.Set = Math.max(3.5, t.players[0].stats.Set);
    delete px.abilities[id];
    po.abilities[id] = tier;
  } });
}
jobs.push(...special);
for (const [stat, pos] of [['Spike', 'WS'], ['Spike', 'OP'], ['Spike', 'MB'], ['Serve', 'WS'], ['Set', 'S'], ['Pass', 'Li'], ['Pass', 'WS'], ['Dig', 'Li'], ['Block', 'MB']])
  jobs.push({ stat, pos, label: `+0.25 ${stat} on ${pos}`, mod: own => { own.players[IDX[pos]].stats[stat] += 0.25; } });

const rows = [];
jobs.forEach((job, order) => {
  if (order % shards !== shard) return;
  let wins = 0, pts = 0, all = 0;
  for (let i = 0; i < n; i++) {
    const a = generateTeam('g' + i, { id: 'A', name: 'Home' }), b = cloneTeam(a, 'B', 'Away');
    const ownIsA = i % 2 === 0;
    job.mod(ownIsA ? a : b, ownIsA ? b : a);
    const res = simulateMatch(a, b, { seed: `tiers:${i}`, bestOf: 3, log: false, params: job.params });
    const o = ownIsA ? 0 : 1;
    if (res.result.winner === o) wins++;
    for (const s of res.sets) { pts += s.score[o]; all += s.score[0] + s.score[1]; }
  }
  const { mod, ...meta } = job;
  rows.push({ order, ...meta, winDelta: +(100 * wins / n - 50).toFixed(2), pointShareDelta: +(100 * pts / all - 50).toFixed(3) });
  console.log(job.label.padEnd(34), rows[rows.length - 1].winDelta);
});
writeFileSync(new URL(`ability-tiers.${shard}.json`, dir), JSON.stringify({ n, rows }));
