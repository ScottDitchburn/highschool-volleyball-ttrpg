// Quality report: optimiser vs naive vs random builds, distributions, variety, runtime, oracle checks.
// Run:  npx vite-node poc/volleyball-manager/builder/scripts/report.ts [seedsPerPosition]
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { SkillStat } from '../../../../src/types';
import { SKILL_STAT_NAMES } from '../../../../src/types';
import { ABILITY_MAP } from '../../../../src/data/abilities';
import { findIneligibleAbilities } from '../../../../src/engine/prereqEngine';
import { apRemaining } from '../../../../src/engine/apEngine';
import { autoBuild, beamBestScore, exhaustiveBestScore, fitOfCharacter, rollSeed, verifyCharacter } from '../autoBuild';
import { greedyBuild, naiveBuild, randomBuild } from '../baselines';
import { POSITION_PROFILES } from '../profiles';
import { POSITIONS, type Position } from '../types';

const N = Number(process.argv[2] ?? 300);
const outDir = fileURLToPath(new URL('../out/', import.meta.url));
mkdirSync(outDir, { recursive: true });

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))))];
};
const r2 = (v: number) => Math.round(v * 100) / 100;
const dist = (xs: number[]) => ({ mean: r2(mean(xs)), p10: r2(pct(xs, 10)), p50: r2(pct(xs, 50)), p90: r2(pct(xs, 90)), min: r2(Math.min(...xs)), max: r2(Math.max(...xs)) });

const seeds = Array.from({ length: N }, (_, i) => `qr-${String(i + 1).padStart(4, '0')}`);
for (const pos of POSITIONS) autoBuild('warm-up', pos); // JIT warm-up, not timed

const report: Record<string, unknown> = { seedsPerPosition: N, generatedWith: 'scripts/report.ts' };
const perPosition: Record<string, unknown> = {};
const md: string[] = [`# Builder quality report`, '', `${N} seeds per position (\`qr-0001\` ... ), fit measured on the neutral (balanced, un-jittered) profile.`, ''];
let illegal = 0;
let baselineIllegal = 0;
const allMs: number[] = [];
const allFastMs: number[] = [];
const fastGaps: number[] = [];

const headline: string[] = ['| Pos | optimiser fit | greedy fit | naive fit | random fit | gain vs greedy | gain vs naive | gain vs random | beats greedy / naive | ms/build (mean / p95) |', '|---|---|---|---|---|---|---|---|---|---|'];

for (const pos of POSITIONS) {
  const profile = POSITION_PROFILES[pos];
  const opt: number[] = [];
  const naive: number[] = [];
  const random: number[] = [];
  const greedy: number[] = [];
  const plain: number[] = [];
  const ms: number[] = [];
  const unspent: number[] = [];
  const abilityOwners = new Map<string, number>();
  const abilityTierSum = new Map<string, number>();
  const signatures = new Map<string, number>();
  const idSignatures = new Map<string, number>();
  const idSets: Set<string>[] = [];
  const years: number[] = [];
  const statSamples: Record<string, number[]> = {};
  const reach = { height: [] as number[], spike: [] as number[], block: [] as number[] };
  const keyStats = (Object.entries(profile.statWeights) as [SkillStat, number][]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s]) => s);
  if (!keyStats.includes('Stamina')) keyStats.push('Stamina');
  const byYear: Record<number, { opt: number[]; naive: number[] }> = { 1: { opt: [], naive: [] }, 2: { opt: [], naive: [] }, 3: { opt: [], naive: [] } };

  for (const seed of seeds) {
    const t0 = performance.now();
    const b = autoBuild(seed, pos);
    ms.push(performance.now() - t0);
    if (verifyCharacter(b.character).length || b.apRemaining < 0) illegal++;
    const t1 = performance.now();
    const fast = autoBuild(seed, pos, { effort: 'fast' });
    allFastMs.push(performance.now() - t1);
    fastGaps.push(b.fitBreakdown.total - fast.fitBreakdown.total);

    const plainFit = autoBuild(seed, pos, { styleJitter: 0 }).fitBreakdown.total;
    plain.push(plainFit);

    const n = naiveBuild(seed, pos);
    const r = randomBuild(seed, pos);
    const g = greedyBuild(seed, pos);
    greedy.push(fitOfCharacter(g, pos).total);
    for (const c of [n, r, g]) if (findIneligibleAbilities(c).length || apRemaining(c) < 0) baselineIllegal++;
    const nf = fitOfCharacter(n, pos).total;
    const rf = fitOfCharacter(r, pos).total;
    opt.push(b.fitBreakdown.total);
    naive.push(nf);
    random.push(rf);
    byYear[b.sim.year].opt.push(b.fit);
    byYear[b.sim.year].naive.push(nf);
    unspent.push(b.apRemaining);
    years.push(b.sim.year);
    for (const s of keyStats) (statSamples[s] ??= []).push(b.sim.stats[s]);
    reach.height.push(b.sim.heightCm);
    reach.spike.push(b.sim.spikeReachCm);
    reach.block.push(b.sim.blockReachCm);
    const entries = Object.entries(b.sim.abilities).sort();
    for (const [id, tier] of entries) {
      abilityOwners.set(id, (abilityOwners.get(id) ?? 0) + 1);
      abilityTierSum.set(id, (abilityTierSum.get(id) ?? 0) + tier);
    }
    const sig = entries.map(([id, t]) => `${id}:${t}`).join(',');
    signatures.set(sig, (signatures.get(sig) ?? 0) + 1);
    const idSig = entries.map(([id]) => id).join(',');
    idSignatures.set(idSig, (idSignatures.get(idSig) ?? 0) + 1);
    idSets.push(new Set(entries.map(([id]) => id)));
  }
  allMs.push(...ms);

  // Variety: mean Jaccard distance between ability sets, overall and within the same school year.
  const jaccard = (a: Set<string>, b: Set<string>) => {
    let inter = 0;
    for (const x of a) if (b.has(x)) inter++;
    const union = a.size + b.size - inter;
    return union === 0 ? 0 : 1 - inter / union;
  };
  const all: number[] = [];
  const sameYear: number[] = [];
  for (let i = 0; i < N; i++) {
    for (let j = i + 1; j < N; j++) {
      const d = jaccard(idSets[i], idSets[j]);
      all.push(d);
      if (years[i] === years[j]) sameYear.push(d);
    }
  }

  const wins = opt.filter((v, i) => v > naive[i] + 1e-9).length;
  const abilities = [...abilityOwners.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id, owners]) => ({ id, name: ABILITY_MAP[id].name, boughtPct: r2((100 * owners) / N), meanTierOrCount: r2(abilityTierSum.get(id)! / owners) }));
  const data = {
    fit: { optimiser: dist(opt), greedy: dist(greedy), naive: dist(naive), random: dist(random) },
    meanGainVsGreedy: r2(mean(opt) - mean(greedy)),
    beatsGreedyPct: r2((100 * opt.filter((v, i) => v > greedy[i] + 1e-9).length) / N),
    worseThanGreedy: opt.filter((v, i) => v < greedy[i] - 1e-9).length,
    noStyleJitter: { fit: dist(plain), meanCostOfJitter: r2(mean(plain) - mean(opt)), worseThanGreedy: plain.filter((v, i) => v < greedy[i] - 1e-9).length, worseThanNaive: plain.filter((v, i) => v < naive[i] - 1e-9).length },
    meanGainVsNaive: r2(mean(opt) - mean(naive)),
    meanGainVsRandom: r2(mean(opt) - mean(random)),
    beatsNaivePct: r2((100 * wins) / N),
    worseThanNaive: opt.filter((v, i) => v < naive[i] - 1e-9).length,
    byYear: Object.fromEntries([1, 2, 3].map((y) => [y, { n: byYear[y].opt.length, optimiser: r2(mean(byYear[y].opt)), naive: r2(mean(byYear[y].naive)) }])),
    keyStats: Object.fromEntries(Object.entries(statSamples).map(([s, xs]) => [s, dist(xs)])),
    heightCm: dist(reach.height),
    spikeReachCm: dist(reach.spike),
    blockReachCm: dist(reach.block),
    abilities,
    apUnspent: { mean: r2(mean(unspent)), zeroPct: r2((100 * unspent.filter((u) => u === 0).length) / N), onePct: r2((100 * unspent.filter((u) => u === 1).length) / N), twoPlusPct: r2((100 * unspent.filter((u) => u >= 2).length) / N), max: Math.max(...unspent) },
    variety: {
      distinctAbilitySetsWithTiers: signatures.size,
      distinctAbilitySetsIgnoringTiers: idSignatures.size,
      mostCommonSetSharePct: r2((100 * Math.max(...idSignatures.values())) / N),
      meanJaccardDistance: r2(mean(all)),
      meanJaccardDistanceSameYear: r2(mean(sameYear)),
      abilitiesPerBuild: dist(idSets.map((s) => s.size)),
    },
    runtimeMs: dist(ms),
  };
  perPosition[pos] = data;
  headline.push(`| ${pos} | ${data.fit.optimiser.mean} | ${data.fit.greedy.mean} | ${data.fit.naive.mean} | ${data.fit.random.mean} | +${data.meanGainVsGreedy} | +${data.meanGainVsNaive} | +${data.meanGainVsRandom} | ${data.beatsGreedyPct}% / ${data.beatsNaivePct}% | ${data.runtimeMs.mean} / ${r2(pct(ms, 95))} |`);
  console.log(pos, JSON.stringify({ opt: data.fit.optimiser.mean, greedy: data.fit.greedy.mean, worseThanGreedy: data.worseThanGreedy, naive: data.fit.naive.mean, random: data.fit.random.mean, wins: data.beatsNaivePct, ms: data.runtimeMs.mean }));
}

// ── Oracle 1: beam search vs exhaustive search over stat movers (small budgets only) ──
const oracle = { cases: 0, beamOptimal: 0, maxGap: 0, meanGap: 0 };
{
  const gaps: number[] = [];
  const small = seeds.filter((s) => rollSeed(s).apTotal <= 12).slice(0, 12);
  for (const seed of small) {
    for (const pos of POSITIONS) {
      const b = autoBuild(seed, pos, { styleJitter: 0 });
      const { heightRoll, verticalRoll } = b.character.physical!;
      const ex = exhaustiveBestScore(seed, pos, b.character.skills!, heightRoll, verticalRoll);
      const beam = beamBestScore(seed, pos, b.character.skills!, heightRoll, verticalRoll, 24);
      const gap = ex - beam;
      gaps.push(gap);
      oracle.cases++;
      if (gap < 1e-6) oracle.beamOptimal++;
    }
  }
  oracle.maxGap = r2(Math.max(0, ...gaps));
  oracle.meanGap = r2(mean(gaps));
  console.log('oracle (beam vs exhaustive)', JSON.stringify(oracle));
}

// ── Oracle 2: can random chip re-assignments beat the chosen one? ──
const perturb = { cases: 0, beaten: 0, maxGap: 0, meanGapWhenBeaten: 0, samplesPerCase: 150 };
{
  const beatenGaps: number[] = [];
  for (const seed of seeds.slice(0, 16)) {
    for (const pos of POSITIONS) {
      const b = autoBuild(seed, pos, { styleJitter: 0 });
      const { heightRoll, verticalRoll } = b.character.physical!;
      const base = b.character.skills!;
      // deterministic LCG, independent of the game seeds
      let x = 12345 + perturb.cases * 977;
      const rand = () => ((x = (x * 1103515245 + 12345) & 0x7fffffff), x / 0x7fffffff);
      let best = -Infinity;
      for (let k = 0; k < perturb.samplesPerCase; k++) {
        const skills = { ...base };
        const swaps = 1 + Math.floor(rand() * 3);
        for (let s = 0; s < swaps; s++) {
          const i = SKILL_STAT_NAMES[Math.floor(rand() * 10)];
          const j = SKILL_STAT_NAMES[Math.floor(rand() * 10)];
          [skills[i], skills[j]] = [skills[j], skills[i]];
        }
        best = Math.max(best, beamBestScore(seed, pos, skills, heightRoll, verticalRoll, 8));
      }
      perturb.cases++;
      const gap = best - b.objective;
      if (gap > 1e-6) {
        perturb.beaten++;
        beatenGaps.push(gap);
      }
    }
  }
  perturb.maxGap = r2(Math.max(0, ...beatenGaps));
  perturb.meanGapWhenBeaten = r2(mean(beatenGaps));
  console.log('perturbation test', JSON.stringify(perturb));
}

// ── Determinism + app import check ──
let deterministic = true;
for (const seed of seeds.slice(0, 20)) {
  for (const pos of POSITIONS) {
    if (JSON.stringify(autoBuild(seed, pos)) !== JSON.stringify(autoBuild(seed, pos))) deterministic = false;
  }
}
let importCheck = 'not run';
try {
  // The app's import path (validates shape, runs migrations). It pulls in the React store, hence the dynamic import.
  const persistence = await import('../../../../src/state/persistence');
  let ok = 0;
  let bad = 0;
  let changed = 0;
  for (const seed of seeds.slice(0, 40)) {
    for (const pos of POSITIONS) {
      const b = autoBuild(seed, pos);
      const copy = JSON.parse(JSON.stringify(b.character));
      const res = persistence.adoptCharacter(copy, persistence.SCHEMA_VERSION, 'builder');
      if (res.ok) {
        ok++;
        if (JSON.stringify(res.character) !== JSON.stringify(b.character)) changed++;
      } else bad++;
    }
  }
  importCheck = `adoptCharacter accepted ${ok}/${ok + bad} generated characters; ${changed} were altered by the app's migrations`;
} catch (e) {
  importCheck = `could not run adoptCharacter here: ${(e as Error).message.split('\n')[0]}`;
}
console.log(importCheck);

report.perPosition = perPosition;
report.legality = { optimiserBuilds: N * POSITIONS.length, optimiserIllegal: illegal, baselineBuilds: 3 * N * POSITIONS.length, baselineIllegal };
report.runtimeMs = { full: dist(allMs), fullP95: r2(pct(allMs, 95)), fast: dist(allFastMs), fastP95: r2(pct(allFastMs, 95)), fastEffortFitLoss: dist(fastGaps), fastEffortWorsePct: r2((100 * fastGaps.filter((g) => g > 1e-6).length) / fastGaps.length) };
report.oracleBeamVsExhaustive = oracle;
report.oracleAssignmentPerturbation = perturb;
report.deterministic = deterministic;
report.importCheck = importCheck;
writeFileSync(`${outDir}quality-report.json`, JSON.stringify(report, null, 2));

md.push('## Headline', '', ...headline, '');
md.push(`- Legality: ${illegal} of ${N * POSITIONS.length} optimiser builds failed the repo's prereq / AP checks; ${baselineIllegal} of ${3 * N * POSITIONS.length} baseline builds did.`);
md.push(`- Runtime, full effort: mean ${r2(mean(allMs))} ms, p95 ${r2(pct(allMs, 95))} ms, max ${r2(Math.max(...allMs))} ms. Fast effort: mean ${r2(mean(allFastMs))} ms, p95 ${r2(pct(allFastMs, 95))} ms.`);
md.push(`- Fast effort vs full effort: worse in ${report.runtimeMs && r2((100 * fastGaps.filter((g) => g > 1e-6).length) / fastGaps.length)}% of builds, mean fit loss ${r2(mean(fastGaps))}.`);
md.push(`- Beam search vs exhaustive search over stat-mover purchases (budgets <= 12 AP, fixed chip assignment): optimal in ${oracle.beamOptimal}/${oracle.cases}, max gap ${oracle.maxGap}.`);
md.push(`- Chip assignment stress test (${perturb.samplesPerCase} random 1-3 swap re-assignments per case): beaten in ${perturb.beaten}/${perturb.cases} cases, max gap ${perturb.maxGap} fit points.`);
md.push(`- Deterministic (same seed + position twice): ${deterministic}.`);
md.push(`- App import: ${importCheck}.`, '');
for (const pos of POSITIONS) {
  const d = perPosition[pos] as any;
  md.push(`## ${pos} - ${POSITION_PROFILES[pos].label}`, '');
  md.push(`Fit by school year (optimiser / naive): ${[1, 2, 3].map((y) => `Y${y} ${d.byYear[y].optimiser} / ${d.byYear[y].naive} (n=${d.byYear[y].n})`).join(', ')}. Worse than naive in ${d.worseThanNaive} builds, worse than greedy in ${d.worseThanGreedy}. With the per-student style jitter switched off the optimiser averages ${d.noStyleJitter.fit.mean} (jitter costs ${d.noStyleJitter.meanCostOfJitter} fit) and is worse than greedy in ${d.noStyleJitter.worseThanGreedy} builds.`, '');
  md.push('| Metric | mean | p10 | p50 | p90 | min | max |', '|---|---|---|---|---|---|---|');
  const row = (label: string, x: any) => md.push(`| ${label} | ${x.mean} | ${x.p10} | ${x.p50} | ${x.p90} | ${x.min} | ${x.max} |`);
  for (const [s, x] of Object.entries(d.keyStats)) row(s, x);
  row('Height cm', d.heightCm);
  row('Spike reach cm', d.spikeReachCm);
  row('Block reach cm', d.blockReachCm);
  row('Abilities per build', d.variety.abilitiesPerBuild);
  md.push('');
  md.push(`AP unspent: mean ${d.apUnspent.mean}; 0 left in ${d.apUnspent.zeroPct}%, 1 left in ${d.apUnspent.onePct}%, 2+ left in ${d.apUnspent.twoPlusPct}% (max ${d.apUnspent.max}).`, '');
  md.push(`Variety: ${d.variety.distinctAbilitySetsIgnoringTiers} distinct ability sets (${d.variety.distinctAbilitySetsWithTiers} counting tiers) in ${N} builds; most common set ${d.variety.mostCommonSetSharePct}%; mean Jaccard distance between two builds ${d.variety.meanJaccardDistance} (${d.variety.meanJaccardDistanceSameYear} within the same school year).`, '');
  md.push('| Ability | bought in | mean tier / copies |', '|---|---|---|');
  for (const a of d.abilities) md.push(`| ${a.name} | ${a.boughtPct}% | ${a.meanTierOrCount} |`);
  md.push('');
}
writeFileSync(`${outDir}quality-report.md`, md.join('\n'));
console.log('wrote out/quality-report.json and out/quality-report.md');
