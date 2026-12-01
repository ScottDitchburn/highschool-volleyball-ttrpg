// Random team generator for tuning. Produces the SimTeam shape the builder emits.
import { makeRng } from './rng.mjs';

const NAMES = ['Sato', 'Suzuki', 'Takahashi', 'Tanaka', 'Watanabe', 'Ito', 'Yamamoto', 'Nakamura', 'Kobayashi', 'Kato',
  'Yoshida', 'Yamada', 'Sasaki', 'Yamaguchi', 'Matsumoto', 'Inoue', 'Kimura', 'Hayashi', 'Shimizu', 'Mori',
  'Abe', 'Ikeda', 'Hashimoto', 'Ishikawa', 'Ogawa', 'Fujita', 'Okada', 'Goto', 'Hasegawa', 'Murakami',
  'Kondo', 'Ishii', 'Sakamoto', 'Endo', 'Aoki', 'Fujii', 'Nishimura', 'Fukuda', 'Ota', 'Miura'];

export const STAT_NAMES = ['Spike', 'Serve', 'Pass', 'Dig', 'Set', 'Block', 'Speed', 'Power', 'IQ', 'Stamina'];

// Starter stat means by position (main stats ~3.0-3.5).
const TEMPLATE = {
  S: { Spike: 2.0, Serve: 2.75, Pass: 2.75, Dig: 2.75, Set: 3.4, Block: 2.25, Speed: 3.0, Power: 2.0, IQ: 3.25, Stamina: 2.75, h: 175 },
  WS: { Spike: 3.25, Serve: 3.0, Pass: 3.0, Dig: 2.85, Set: 2.0, Block: 2.5, Speed: 2.75, Power: 3.0, IQ: 2.5, Stamina: 3.0, h: 180 },
  OP: { Spike: 3.4, Serve: 3.0, Pass: 2.0, Dig: 2.4, Set: 2.0, Block: 2.75, Speed: 2.5, Power: 3.25, IQ: 2.5, Stamina: 2.75, h: 184 },
  MB: { Spike: 3.0, Serve: 2.5, Pass: 1.75, Dig: 1.9, Set: 1.75, Block: 3.4, Speed: 2.75, Power: 2.75, IQ: 2.85, Stamina: 2.5, h: 188 },
  Li: { Spike: 1.5, Serve: 2.0, Pass: 3.5, Dig: 3.5, Set: 2.5, Block: 1.25, Speed: 3.25, Power: 1.75, IQ: 3.0, Stamina: 3.0, h: 168 },
};

// [abilityId, probability, minTier, maxTier]
const ABILITY_POOL = {
  S: [['setting-form', 0.7, 1, 2], ['athletic-setting', 0.5, 1, 2], ['playcalling', 0.6, 1, 2], ['setter-dumps', 0.4, 1, 2],
    ['jump-float-serve', 0.8, 1, 2], ['emergency-setting', 0.2, 1, 1], ['mental-fortitude', 0.2, 1, 2]],
  WS: [['route-running-ws', 0.7, 1, 2], ['backrow-attack', 0.5, 1, 1], ['jump-serve', 0.55, 1, 2], ['jump-float-serve', 0.6, 1, 2],
    ['tooling-the-block', 0.3, 1, 2], ['hitting-angles', 0.3, 1, 2], ['out-of-system-hitting', 0.4, 1, 2], ['hustle', 0.3, 1, 2],
    ['overhand-pass', 0.3, 1, 1], ['block-breaker', 0.2, 1, 2], ['mental-fortitude', 0.2, 1, 2], ['form-reading', 0.15, 1, 1]],
  OP: [['jump-serve', 0.7, 1, 3], ['backrow-attack', 0.6, 1, 2], ['block-breaker', 0.5, 1, 2], ['out-of-system-hitting', 0.4, 1, 2],
    ['left-handed', 0.15, 1, 1], ['route-running-ws', 0.3, 1, 1], ['tooling-the-block', 0.2, 1, 2], ['jump-float-serve', 0.6, 1, 2],
    ['mental-fortitude', 0.2, 1, 2]],
  MB: [['read-block', 0.8, 1, 3], ['route-running-mb', 0.7, 1, 2], ['guess-blocking', 0.15, 1, 1], ['double-jump', 0.25, 1, 2],
    ['swing-block', 0.3, 1, 1], ['jump-float-serve', 0.6, 1, 2], ['block-follow', 0.2, 1, 1]],
  Li: [['hustle', 0.7, 1, 3], ['form-reading', 0.5, 1, 1], ['overhand-pass', 0.6, 1, 1], ['emergency-setting', 0.5, 1, 2],
    ['block-follow', 0.5, 1, 2], ['mental-fortitude', 0.2, 1, 2]],
};

const ROSTER = ['S', 'WS', 'MB', 'OP', 'WS', 'MB', 'Li', 'S', 'WS', 'OP', 'MB', 'WS', 'Li'];

function q25(x) {
  return Math.round(x * 4) / 4;
}

export function generateTeam(seed, opts = {}) {
  const rng = makeRng('team:' + seed);
  const level = opts.level ?? 0;
  const id = opts.id ?? 'T' + String(seed).replace(/[^A-Za-z0-9]/g, '');
  const used = new Set();
  const players = [];
  ROSTER.forEach((pos, i) => {
    const starter = i < 7;
    const t = TEMPLATE[pos];
    let name;
    do name = NAMES[Math.floor(rng() * NAMES.length)]; while (used.has(name));
    used.add(name);
    const stats = {};
    for (const s of STAT_NAMES) {
      const noise = (rng() + rng() + rng() - 1.5) * 0.5; // ~ +-0.25 typical
      stats[s] = Math.max(1, Math.min(4.75, q25(t[s] + level + (starter ? 0 : -0.35) + noise)));
    }
    const heightCm = Math.round(t.h + (rng() + rng() - 1) * 7);
    const vertical = Math.round(52 + stats.Power * 3 + stats.Speed * 2 + (rng() - 0.5) * 12);
    const abilities = {};
    for (const [aid, prob, lo, hi] of ABILITY_POOL[pos]) {
      if (rng() < prob * (starter ? 1 : 0.6)) abilities[aid] = lo + Math.floor(rng() * (hi - lo + 1));
    }
    if (abilities['jump-serve'] && abilities['jump-float-serve']) {
      if (rng() < 0.5) delete abilities['jump-serve']; else delete abilities['jump-float-serve'];
    }
    players.push({
      id: `${id}-${i + 1}`, name, number: i + 1, position: pos, year: starter ? 2 + Math.floor(rng() * 2) : 1 + Math.floor(rng() * 2),
      heightCm, spikeReachCm: Math.round(1.3 * heightCm + vertical), blockReachCm: Math.round(1.3 * heightCm + 0.85 * vertical),
      stats, abilities,
    });
  });
  // one starter is the captain
  const cap = players[Math.floor(rng() * 6)];
  cap.abilities['captain-reliability'] = 1 + Math.floor(rng() * 2);
  const team = {
    id, name: opts.name ?? `Team ${seed}`, players,
    lineup: {
      // court positions 1..6: S, WS, MB, OP, WS, MB (setter opposite the opposite, 5-1)
      rotation: players.slice(0, 6).map(p => p.id),
      libero: players[6].id,
      bench: players.slice(7).map(p => p.id),
    },
    tactics: { serveRisk: 'normal', blockScheme: 'read', serveTarget: 'weakest', tempo: 'balanced', ...(opts.tactics || {}) },
  };
  if (opts.archetype) applyArchetype(team, opts.archetype);
  return team;
}

export function cloneTeam(team, id, name) {
  const t = JSON.parse(JSON.stringify(team));
  if (id && id !== team.id) {
    const map = new Map();
    for (const p of t.players) {
      const nid = p.id.startsWith(team.id) ? id + p.id.slice(team.id.length) : `${id}-${p.id}`;
      map.set(p.id, nid);
      p.id = nid;
    }
    t.lineup.rotation = t.lineup.rotation.map(x => map.get(x));
    t.lineup.libero = t.lineup.libero ? map.get(t.lineup.libero) : null;
    t.lineup.bench = (t.lineup.bench || []).map(x => map.get(x));
    t.id = id;
  }
  if (name) t.name = name;
  return t;
}

export function shiftStats(team, delta, statNames = STAT_NAMES) {
  for (const p of team.players) for (const s of statNames) p.stats[s] = Math.max(0.25, p.stats[s] + delta);
  return team;
}

const ROUTE_ABILITIES = ['route-running-mb', 'route-running-ws', 'backrow-attack', 'playcalling', 'setter-dumps'];

// 'two-pin': strip every route/option ability. 'full-combo': everyone runs routes.
export function applyArchetype(team, archetype) {
  for (const p of team.players) {
    for (const a of ROUTE_ABILITIES) delete p.abilities[a];
    if (archetype === 'full-combo') {
      if (p.position === 'MB') p.abilities['route-running-mb'] = 3;
      if (p.position === 'WS' || p.position === 'OP') {
        p.abilities['route-running-ws'] = 3;
        p.abilities['backrow-attack'] = 2;
      }
      if (p.position === 'S') p.abilities.playcalling = 3;
    } else if (archetype === 'quick-heavy') {
      if (p.position === 'MB') p.abilities['route-running-mb'] = 3;
      if (p.position === 'S') p.abilities.playcalling = 2;
      if (p.position === 'WS') p.abilities['route-running-ws'] = 1;
    } else if (archetype === 'pin-heavy') {
      if (p.position === 'WS' || p.position === 'OP') p.abilities['backrow-attack'] = 1;
    }
  }
  if (archetype === 'quick-heavy') team.tactics.tempo = 'fast';
  if (archetype === 'pin-heavy') team.tactics.tempo = 'high';
  return team;
}
