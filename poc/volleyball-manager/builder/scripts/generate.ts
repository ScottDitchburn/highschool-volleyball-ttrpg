// Writes out/user-pool.json and out/schools.json.
// Run:  npx vite-node poc/volleyball-manager/builder/scripts/generate.ts [poolSeed]
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { verifyCharacter } from '../autoBuild';
import { playerName } from '../names';
import { generateSchool, studentSeeds, suggestPositions, verifyTeam, type School } from '../squad';
import { POSITIONS, type Archetype, type Position, type Strength } from '../types';

const outDir = fileURLToPath(new URL('../out/', import.meta.url));
mkdirSync(outDir, { recursive: true });
const poolSeed = process.argv[2] ?? 'user-pool-2026';

// ── User pool ───────────────────────────────────────────────────────────────
let t0 = performance.now();
const seeds = studentSeeds(poolSeed, 15);
const suggestion = suggestPositions(seeds);
const takenFamilies = new Set<string>();
const pool = {
  poolSeed,
  quotas: suggestion.quotas,
  positions: POSITIONS,
  note: 'rating = fit rescaled per position (50 = average optimised build, 15 per sd). fitMatrix rows follow students[], columns follow positions[].',
  fitMatrix: suggestion.fitMatrix,
  students: suggestion.students.map((s) => {
    const name = playerName(s.seed, takenFamilies);
    const build = suggestion.builds.get(`${s.seed}|${s.suggested}`)!;
    build.character.name = name;
    build.sim.name = name;
    return {
      seed: s.seed,
      name,
      rolls: s.rolls,
      rating: s.rating,
      fit: s.fit,
      bestAt: s.bestAt,
      alsoGoodAt: s.alsoGoodAt,
      suggestedPosition: s.suggested,
      autoBuild: {
        position: build.position,
        fit: build.fit,
        fitBreakdown: build.fitBreakdown,
        rating: build.rating,
        apTotal: build.apTotal,
        apSpent: build.apSpent,
        apRemaining: build.apRemaining,
        rationale: build.rationale,
        sim: build.sim,
        character: build.character,
      },
      otherPositions: Object.fromEntries(
        POSITIONS.filter((p) => p !== s.suggested).map((p) => {
          const b = suggestion.builds.get(`${s.seed}|${p}`)!;
          return [p, { fit: b.fit, rating: b.rating, stats: b.sim.stats, spikeReachCm: b.sim.spikeReachCm, blockReachCm: b.sim.blockReachCm, abilities: b.sim.abilities }];
        }),
      ),
    };
  }),
};
writeFileSync(`${outDir}user-pool.json`, JSON.stringify(pool, null, 2));
console.log(`user-pool.json: 15 students x 5 positions in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
for (const s of pool.students) {
  console.log(`  ${s.name.padEnd(20)} y${s.rolls.year} AP${String(s.rolls.apTotal).padStart(3)}  ${POSITIONS.map((p) => `${p} ${s.rating[p].toFixed(0).padStart(3)}`).join('  ')}  -> ${s.suggestedPosition}  (best ${s.bestAt}${s.alsoGoodAt.length ? `, also ${s.alsoGoodAt.join('/')}` : ''})`);
}

// ── Schools ─────────────────────────────────────────────────────────────────
const takenSchoolNames = new Set<string>();
const npcPlan: { archetype: Archetype; strength: Strength }[] = [
  { archetype: 'iron-wall', strength: 'strong' },
  { archetype: 'serve-receive', strength: 'average' },
  { archetype: 'power-offence', strength: 'elite' },
  { archetype: 'speed-combination', strength: 'strong' },
  { archetype: 'balanced', strength: 'average' },
  { archetype: 'iron-wall', strength: 'below-average' },
  { archetype: 'power-offence', strength: 'weak' },
  { archetype: 'speed-combination', strength: 'average' },
  { archetype: 'serve-receive', strength: 'elite' },
];
t0 = performance.now();
const schools: School[] = [];
schools.push(
  generateSchool(poolSeed, {
    name: 'Your School',
    archetype: 'balanced',
    studentSeeds: seeds,
    positions: suggestion.assignment as Record<string, Position>,
    takenSchoolNames,
  }),
);
npcPlan.forEach((plan, i) => schools.push(generateSchool(`npc-school-${i + 1}`, { ...plan, takenSchoolNames })));

let problems = 0;
for (const school of schools) {
  for (const p of verifyTeam(school.team)) { problems++; console.log('TEAM PROBLEM', school.team.name, p); }
  for (const r of school.roster) for (const p of verifyCharacter(r.character)) { problems++; console.log('CHARACTER PROBLEM', r.name, p); }
}
writeFileSync(
  `${outDir}schools.json`,
  JSON.stringify(
    {
      note: 'schools[0] is the user school (the user-pool.json students at their suggested positions). team is the SimTeam the match engine consumes; roster carries the repo Character per player id.',
      schools: schools.map((s) => ({ seed: s.seed, isUser: s.seed === poolSeed, name: s.team.name, archetype: s.archetype, strength: s.strength, summary: s.summary, team: s.team, roster: s.roster })),
    },
    null,
    2,
  ),
);
console.log(`schools.json: ${schools.length} schools in ${((performance.now() - t0) / 1000).toFixed(1)} s, ${problems} problems`);
for (const s of schools) {
  const sm = s.summary;
  console.log(`  ${s.team.name.padEnd(22)} ${s.archetype.padEnd(18)} ${s.strength.padEnd(14)} starters ${sm.starterRating.toFixed(1)} roster ${sm.rosterRating.toFixed(1)} years ${sm.yearMix[1]}/${sm.yearMix[2]}/${sm.yearMix[3]} AP ${sm.totalAp} block ${sm.starterBlockReachCm} spike ${sm.starterSpikeReachCm}`);
}
if (problems) process.exit(1);
