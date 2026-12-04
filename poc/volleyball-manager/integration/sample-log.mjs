// Writes one logged match on the current defaults for the match-history display work.
import fs from 'node:fs';
import { simulateMatch } from '../engine/engine.mjs';
import { formatMatch } from '../engine/commentary.mjs';
const here = new URL('.', import.meta.url);
const schools = JSON.parse(fs.readFileSync(new URL('../builder/out/schools.json', here), 'utf8')).schools;
const a = schools.find(s => s.isUser), b = schools.find(s => s.name === 'Aozora High');
// No generated build buys Momentum Player yet; one user wing owns it here so the history shows the match-start roll.
const home = JSON.parse(JSON.stringify(a.team));
const wing = home.players.find(p => p.position === 'WS' && home.lineup.rotation.includes(p.id));
wing.abilities['momentum-player'] = 1;
const match = simulateMatch(home, { ...b.team, ai: true }, { seed: process.argv[2] || 'history-sample-1', bestOf: 3 });
fs.writeFileSync(new URL('./out/sample-match.json', here), JSON.stringify(match));
fs.writeFileSync(new URL('./out/sample-match.txt', here), formatMatch(match));
const types = {};
for (const s of match.sets) for (const r of s.rallies) for (const e of r.events) (types[e.type] ??= new Set()).add(e.outcome);
console.log(match.sets.map(s => s.score.join('-')).join(', '));
for (const [t, o] of Object.entries(types)) console.log(t.padEnd(14), [...o].join(' | '));
