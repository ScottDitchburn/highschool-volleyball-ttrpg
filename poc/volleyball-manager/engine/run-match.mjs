#!/usr/bin/env node
// CLI: node run-match.mjs [teamA.json teamB.json] [--seed s] [--bestOf 3|5] [--out path.json] [--txt path.txt]
// Without team files, two generated teams are used.
import { readFileSync, writeFileSync } from 'node:fs';
import { simulateMatch } from './engine.mjs';
import { generateTeam } from './teamgen.mjs';
import { formatMatch } from './commentary.mjs';

const args = process.argv.slice(2);
const opt = { seed: 'demo', bestOf: 3, out: 'match-log.json', txt: null };
const files = [];
for (let i = 0; i < args.length; i++) {
  if (args[i].startsWith('--')) opt[args[i].slice(2)] = args[++i];
  else files.push(args[i]);
}
const load = f => JSON.parse(readFileSync(f, 'utf8'));
const teamA = files[0] ? load(files[0]) : generateTeam(opt.seed + '-home', { id: 'H', name: 'Home' });
const teamB = files[1] ? load(files[1]) : generateTeam(opt.seed + '-away', { id: 'A', name: 'Away' });
if (!files[2] && files.length < 2) console.error(files.length ? 'Only one team file given; generating the opponent.' : 'No team files given; using generated teams.');
const log = simulateMatch(teamA, teamB, { seed: files[2] ?? opt.seed, bestOf: Number(opt.bestOf) });
writeFileSync(opt.out, JSON.stringify(log));
if (opt.txt) writeFileSync(opt.txt, formatMatch(log));
console.log(`${log.teams[0].name} ${log.result.setsWon[0]}-${log.result.setsWon[1]} ${log.teams[1].name}  (${log.sets.map(s => s.score.join('-')).join(', ')})  -> ${opt.out}${opt.txt ? ', ' + opt.txt : ''}`);
