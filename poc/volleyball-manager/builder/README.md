# Volleyball Manager POC - builder

Seed -> best character build for a position, pool -> position suggestions, seed -> full school.
Proof of concept for the planned "Volleyball Manager" mode. Nothing here is wired into the app; it only
reads the repo's rules code (`src/rng/seeded.ts`, `src/data/abilities.ts`, `src/engine/*`, `src/types.ts`).

## Run

From the repo root (Node 20+, no extra dependencies; `vite-node` ships with the repo's vitest):

```bash
npx vite-node poc/volleyball-manager/builder/scripts/smoke.ts alpha bravo        # print builds for a few seeds
npx vite-node poc/volleyball-manager/builder/scripts/generate.ts                 # out/user-pool.json + out/schools.json
npx vite-node poc/volleyball-manager/builder/scripts/report.ts 300               # out/quality-report.{md,json} (several minutes)
npx vite-node poc/volleyball-manager/builder/scripts/calibrate.ts 400            # rewrite calibration.ts (after changing profiles)
npx vite-node poc/volleyball-manager/builder/scripts/tables.ts                   # profile tables as markdown (for this README)
npx vite-node poc/volleyball-manager/builder/scripts/bench.ts 40                 # search-effort settings: fit vs ms
npx tsc -p poc/volleyball-manager/builder/tsconfig.json                          # type-check
```

## API (`index.ts`)

```ts
autoBuild(seed, position, { archetype?, effort?: 'fast' | 'full', name?, id?, number?, styleJitter? })
  -> { character, sim, rationale, fit, fitBreakdown, rating, objective, apTotal, apSpent, apRemaining, ... }
suggestPositions(seeds, { quotas?, archetype?, effort?, fillExtras? })
  -> { students[{ seed, rolls, fit, rating, bestAt, alsoGoodAt, suggested }], assignment, fitMatrix, builds }
generateSchool(schoolSeed, { name?, archetype?, strength?, quotas?, studentSeeds?, positions? })
  -> { team: SimTeam, roster[{ id, seed, name, number, position, role, captain, rating, rolls, character, rationale }], summary }
verifyCharacter(character) -> string[]   // replay through the repo's evaluateAbility + findIneligibleAbilities + apRemaining
verifyTeam(team) -> string[]             // legal 5-1 order, ids, numbers
```

- `character` is the repo's `Character` type (seeded, `seed` set, rolls in the pools, `skills`, `physical`,
  `selectedAbilities` with resolved choosers, recomputed `reaches` / `apBudget`). The report passes generated
  characters through the app's own `adoptCharacter` import path.
- `sim` is the match-engine `SimPlayer`: effective stats and reaches from `applyStatEffects` /
  `applyDerivedEffects`; `abilities[id]` = tier (1-based) for tiered abilities, purchase count otherwise.
- `fit` is one number on the neutral profile: `sum(statWeight x stat) + reach terms + ability values - stamina penalty`.
  `rating` rescales it per position (50 = average optimised build, 15 per standard deviation, constants in
  `calibration.ts`) so positions can be compared for one student.
- Same seed + position (+ options) always returns the same build. All randomness comes from the repo's
  `seededDiceFaces` with `vm-*` slot keys, so it never collides with the app's own slots.

## How a build is found

1. **Rolls** come from the repo's seeded functions (two 3d10, ten 4d4 chips, year, year bonus, experience).
2. **Physical**: both Height/Vertical assignments are searched (cheap screening search each; the full search on
   the leader, and on the other one too if they screen within 1.5 fit points). The reach terms of the fit decide.
3. **Chips**: the ten chips start in strict priority order (best chip on the heaviest stat). Extra starting
   points are built by reserving the smallest chip that meets (or is one 0.25 step short of) each stat prereq
   of every valued ability; each start is hill-climbed over all 45 pairwise swaps on a cheap proxy
   (stat value + knapsack value of the abilities unlocked now + of those one bump away). The top 4 distinct
   assignments go to the ability search. In `full` effort the winner is then polished with real searches of
   every swap that gives up at most 1.0 fit point of raw stat value, repeated while it improves (max 3 rounds).
4. **Abilities**: two layers.
   - *Stat movers* (Quick Learner, Game Study, Training, Weight Lifting, Rest, Footage Maestro, Aggressive
     Spiker, Growth Spurt, Boom Jump Technique, Swing Block; choosers expanded into one action per option,
     straight from `abilities.ts`) are explored with a beam search over purchase multisets (width 24).
   - For every node, the rest of the AP is filled by an **exact multiple-choice knapsack** over the position's
     value table (one slot per ability with its cumulative tier costs/values; the two serves share a slot;
     Standing Block hangs off Double Jump III). Knapsack tables are cached per "which abilities are unlocked"
     bitmask, so the look-ahead ("is a Quick Learner on Set worth it because it unlocks Athletic Setting and
     Playcalling?") is exact, not heuristic.
   - Legality inside the search: AP never negative; max purchases; Quick Learner's "no stat 3.75+" gate
     (bought first, at most the last copy may reach 3.75, no base chip at 3.75+); a purchase may not satisfy its
     own prereq (Aggressive Spiker needs Power 3.25 before its +0.25); prereqs must still hold in the final
     state; effective Stamina may not end below the position floor (or below the chip, if the chip is lower).
5. **Verification** with the repo's own functions: the purchases are replayed in order through
   `evaluateAbility` (eligible + affordable at the time of purchase), then `findIneligibleAbilities` must be
   empty, `apRemaining >= 0`, no unresolved chooser. The fit predicted by the search must equal the fit
   recomputed from `applyStatEffects` / `applyDerivedEffects`. A build that fails is discarded for the next
   candidate; `autoBuild` throws rather than return an unverified build.
6. **Variety**: each student has a seed-derived taste (every ability's value x 0.8-1.2) and 12% of students
   are naturally left-handed (only they may take the creation-only Left Handed). `fit` is always reported on
   the un-jittered table.

`suggestPositions` builds every student at every position, converts fit to rating, and solves a weighted
assignment (Hungarian algorithm): one slot per quota place, starter slots weight 1.0, backup slots 0.6.
Default quotas 2 S / 5 WS / 2 OP / 4 MB / 2 Li, starters 1 / 2 / 1 / 2 / 1.

`generateSchool` derives student seeds `<schoolSeed>/s01...`, screens them with `fast` builds, assigns
positions, then does `full` builds with the archetype's biased tables. Strength changes only *who gets
recruited*, never the rules: weak = bottom 15 of 45 candidates, below-average = bottom 15 of 24,
average = the first 15, strong = best-fitting 15 of 30, elite = best-fitting 15 of 45. Lineup is a 5-1 in
court order 1-6 = S, WS, MB, OP, WS, MB (S opposite OP, WS opposite WS, MB opposite MB), best libero, the
rest on the bench; the senior-most starter (Captain Reliability breaks ties) wears number 1.

## Position profiles and value tables

Source of truth: `profiles.ts` (regenerate this section with `scripts/tables.ts`). Stat weights sum to 10
per position; a stat is worth `weight x value` fit points, reach is worth the listed points per 10 cm above
300 cm, an ability tier is worth the listed points.

| Stat | S | WS | OP | MB | Li |
|---|---|---|---|---|---|
| Spike | 0.40 | 2.20 | 2.60 | 1.60 | 0.05 |
| Serve | 0.90 | 1.00 | 1.10 | 0.70 | 0.10 |
| Pass | 0.50 | 1.60 | 0.50 | 0.30 | 2.80 |
| Dig | 0.70 | 1.00 | 0.60 | 0.30 | 2.80 |
| Set | 3.00 | 0.10 | 0.30 | 0.30 | 0.60 |
| Block | 0.60 | 0.60 | 1.20 | 2.80 | 0.05 |
| Speed | 1.20 | 0.90 | 0.70 | 1.40 | 1.40 |
| Power | 0.30 | 1.20 | 1.60 | 0.80 | 0.20 |
| IQ | 1.60 | 0.60 | 0.60 | 1.10 | 1.00 |
| Stamina | 0.80 | 0.80 | 0.80 | 0.70 | 1.00 |
| Spike reach (per 10 cm) | 0.2 | 1.4 | 1.4 | 0.9 | 0.05 |
| Block reach (per 10 cm) | 0.6 | 0.6 | 1 | 1.8 | 0 |
| Stamina floor | 2 | 2 | 2 | 1.75 | 2 |

**S - Setter.** Physical rule: Moderate: block reach matters a little (front-row setter), spike reach barely.

| Ability | Tier I cost | value per tier |
|---|---|---|
| Athletic Setting | 2 AP | 3 / 1.4 / 1.2 / 1 / 0.8 |
| Playcalling | 2 AP | 3 / 1.6 / 1.4 |
| Setting Form | 2 AP | 2.2 / 1 / 0.8 |
| Setter Dumps | 2 AP | 1.4 / 0.6 / 0.5 / 0.4 / 0.4 |
| Jump Serve | 3 AP | 1.6 / 0.7 / 0.6 / 0.5 / 0.4 |
| Jump Float Serve | 2 AP | 1.4 / 0.6 / 0.5 / 0.4 / 0.3 |
| Overhand Pass | 2 AP | 0.8 |
| Hustle | 2 AP | 1 / 0.5 / 0.4 / 0.3 |
| Block Follow | 3 AP | 0.8 / 0.4 / 0.3 / 0.3 |
| Read Block | 3 AP | 1 / 0.5 / 0.4 / 0.3 / 0.3 |
| Guess Blocking | 4 AP | 0.5 |
| Form Reading | 6 AP | 0.8 |
| Left Handed | 2 AP | 0.8 |
| Mental Fortitude | 1 AP | 0.9 / 0.4 / 0.3 / 0.25 / 0.2 |
| Captain Reliability | 2 AP | 1.4 / 0.6 / 0.5 / 0.4 / 0.3 |

**WS - Wing Spiker.** Physical rule: Spike reach first, block reach second.

| Ability | Tier I cost | value per tier |
|---|---|---|
| Route Running (WS) | 2 AP | 2.4 / 1.2 / 1 / 0.8 |
| Backrow Attack | 2 AP | 1.8 / 1.2 |
| Hitting Angles | 2 AP | 1.8 / 0.9 / 0.7 / 0.6 |
| Tooling the Block | 2 AP | 1.6 / 0.8 / 0.6 / 0.5 / 0.4 |
| Block Breaker | 3 AP | 1.6 / 0.8 / 0.7 / 0.6 / 0.5 |
| Out of System Hitting | 2 AP | 1.6 / 0.8 / 0.6 / 0.5 |
| Jump Serve | 3 AP | 1.8 / 0.8 / 0.7 / 0.6 / 0.5 |
| Jump Float Serve | 2 AP | 1.4 / 0.6 / 0.5 / 0.4 / 0.3 |
| Overhand Pass | 2 AP | 1 |
| Hustle | 2 AP | 1.2 / 0.6 / 0.5 / 0.4 |
| Block Follow | 3 AP | 1 / 0.5 / 0.4 / 0.3 |
| Form Reading | 6 AP | 1.2 |
| Read Block | 3 AP | 0.8 / 0.4 / 0.3 / 0.3 / 0.2 |
| Guess Blocking | 4 AP | 0.4 |
| Double Jump | 3 AP | 0.3 / 0.2 / 0.2 |
| Emergency Setting | 3 AP | 0.5 / 0.3 / 0.2 / 0.2 |
| Left Handed | 2 AP | 0.6 |
| Mental Fortitude | 1 AP | 0.9 / 0.4 / 0.3 / 0.25 / 0.2 |
| Captain Reliability | 2 AP | 1.4 / 0.6 / 0.5 / 0.4 / 0.3 |

**OP - Opposite.** Physical rule: Spike reach first, block reach close behind (blocks the opposing ace).

| Ability | Tier I cost | value per tier |
|---|---|---|
| Block Breaker | 3 AP | 2.2 / 1 / 0.9 / 0.8 / 0.7 |
| Backrow Attack | 2 AP | 2.2 / 1.2 |
| Hitting Angles | 2 AP | 2 / 1 / 0.8 / 0.6 |
| Out of System Hitting | 2 AP | 2 / 1 / 0.8 / 0.6 |
| Tooling the Block | 2 AP | 1.6 / 0.8 / 0.6 / 0.5 / 0.4 |
| Route Running (WS) | 2 AP | 1.6 / 0.8 / 0.6 / 0.5 |
| Jump Serve | 3 AP | 2 / 0.9 / 0.8 / 0.7 / 0.6 |
| Jump Float Serve | 2 AP | 1.2 / 0.5 / 0.4 / 0.4 / 0.3 |
| Read Block | 3 AP | 1.4 / 0.7 / 0.6 / 0.5 / 0.4 |
| Guess Blocking | 4 AP | 0.8 |
| Double Jump | 3 AP | 0.5 / 0.3 / 0.3 |
| Left Handed | 2 AP | 1.6 |
| Emergency Setting | 3 AP | 0.9 / 0.4 / 0.3 / 0.3 |
| Hustle | 2 AP | 0.7 / 0.35 / 0.3 / 0.25 |
| Block Follow | 3 AP | 0.7 / 0.35 / 0.3 / 0.25 |
| Overhand Pass | 2 AP | 0.4 |
| Mental Fortitude | 1 AP | 0.9 / 0.4 / 0.3 / 0.25 / 0.2 |
| Captain Reliability | 2 AP | 1.4 / 0.6 / 0.5 / 0.4 / 0.3 |

**MB - Middle Blocker.** Physical rule: Block reach first, spike reach second; a standing reach of 250 cm also unlocks Double Jump.

| Ability | Tier I cost | value per tier |
|---|---|---|
| Read Block | 3 AP | 3 / 1.4 / 1.2 / 1 / 0.9 |
| Route Running (MB) | 2 AP | 2.6 / 1.3 / 1.1 / 0.9 |
| Guess Blocking | 4 AP | 1.6 |
| Double Jump | 3 AP | 1.2 / 0.7 / 0.7 |
| Standing Block | 2 AP | 0.9 |
| Hitting Angles | 2 AP | 1.2 / 0.6 / 0.5 / 0.4 |
| Tooling the Block | 2 AP | 0.9 / 0.4 / 0.3 / 0.3 / 0.2 |
| Block Breaker | 3 AP | 1 / 0.5 / 0.4 / 0.4 / 0.3 |
| Out of System Hitting | 2 AP | 0.5 / 0.3 / 0.2 / 0.2 |
| Jump Serve | 3 AP | 1.3 / 0.6 / 0.5 / 0.4 / 0.3 |
| Jump Float Serve | 2 AP | 1.2 / 0.5 / 0.4 / 0.4 / 0.3 |
| Hustle | 2 AP | 0.4 / 0.2 / 0.2 / 0.2 |
| Emergency Setting | 3 AP | 0.3 / 0.2 / 0.1 / 0.1 |
| Left Handed | 2 AP | 0.5 |
| Mental Fortitude | 1 AP | 0.9 / 0.4 / 0.3 / 0.25 / 0.2 |
| Captain Reliability | 2 AP | 1.4 / 0.6 / 0.5 / 0.4 / 0.3 |

**Li - Libero.** Physical rule: Largely irrelevant; reach only breaks ties.

| Ability | Tier I cost | value per tier |
|---|---|---|
| Form Reading | 6 AP | 3 |
| Hustle | 2 AP | 2.6 / 1.3 / 1.1 / 0.9 |
| Block Follow | 3 AP | 2.4 / 1.2 / 1 / 0.9 |
| Overhand Pass | 2 AP | 1.8 |
| Emergency Setting | 3 AP | 1.6 / 0.8 / 0.6 / 0.5 |
| Mental Fortitude | 1 AP | 1 / 0.5 / 0.4 / 0.3 / 0.3 |
| Captain Reliability | 2 AP | 1 / 0.4 / 0.3 / 0.3 / 0.2 |

| Archetype | stat weight multipliers | reach multipliers | ability value multipliers |
|---|---|---|---|
| balanced | - | - | - |
| iron-wall | Block x1.3 | block x1.5 | Read Block x1.6, Guess Blocking x1.6, Double Jump x1.5, Standing Block x1.5, Block Follow x1.2 |
| serve-receive | Serve x1.3, Pass x1.3, Dig x1.25 | - | Jump Serve x1.6, Jump Float Serve x1.6, Overhand Pass x1.5, Hustle x1.4, Block Follow x1.4, Form Reading x1.4, Mental Fortitude x1.2 |
| power-offence | Spike x1.25, Power x1.35 | spike x1.4 | Block Breaker x1.6, Hitting Angles x1.3, Tooling the Block x1.3, Out of System Hitting x1.4, Backrow Attack x1.4, Jump Serve x1.2 |
| speed-combination | Speed x1.35, IQ x1.25 | - | Route Running (WS) x1.6, Route Running (MB) x1.6, Playcalling x1.4, Athletic Setting x1.4, Setting Form x1.3, Backrow Attack x1.3, Setter Dumps x1.2 |

## Results (300 seeds per position, full table in `out/quality-report.md`)

| Pos | optimiser | greedy | naive | random | beats greedy / naive |
|---|---|---|---|---|---|
| S | 44.18 | 40.21 | 31.54 | 26.56 | 83% / 100% |
| WS | 44.89 | 41.62 | 32.58 | 29.16 | 99% / 100% |
| OP | 45.48 | 43.63 | 33.72 | 29.82 | 92% / 100% |
| MB | 45.18 | 43.19 | 32.27 | 28.32 | 85% / 100% |
| Li | 41.97 | 34.96 | 30.45 | 25.37 | 96% / 100% |

- *naive* = bigger roll to Height, chips in priority order, random non-flavour purchases until broke.
  *random* = random physical assignment, random chips, random purchases from all 45 abilities.
  *greedy* = chips in priority order, better-reach physical assignment, best value-per-AP purchase from the
  position table, no stat movers. Every baseline build is legal by the repo's checks.
- The builds that lose to greedy lose only because of the per-student taste jitter; with `styleJitter: 0`
  the optimiser is never below greedy in 1500 builds (and the jitter costs 0.05-0.14 fit on average).
- 0 of 1500 optimiser builds failed the repo's prereq / AP verification; AP is fully spent in 89-100% of
  builds and never more than 1 AP is left.
- Runtime on the dev machine while another CPU-heavy job was running: full effort mean 96 ms, p95 222 ms;
  fast effort mean 30 ms, p95 58 ms (fast is worse than full in 20% of builds, by 0.11 fit on average).
  Unloaded runs of `scripts/bench.ts` were roughly half that. Treat the absolute numbers as pessimistic.

## Outputs (`out/`)

- `user-pool.json` - one 15-student pool (`user-pool-2026`): per student the raw seed rolls, fit and rating at
  all five positions (`fitMatrix` holds the ratings), `bestAt` / `alsoGoodAt`, the suggested position, and the
  full auto-build for it (`character`, `sim`, `rationale`); the other four builds are summarised.
- `schools.json` - the user's school plus 9 NPC schools (archetype x strength): `team` is the `SimTeam`,
  `roster` carries the repo `Character`, seed, rolls and rationale per player id, `summary` a few numbers.
- `quality-report.md` / `.json` - optimiser vs greedy / naive / random builds, stat and reach
  distributions, ability purchase rates, AP left over, variety, runtime, and the oracle checks.

## Known limitations

- **The value tables are judgement, not measurement.** The match engine did not exist when this was written;
  ability values and stat weights encode the engine's stated ability roles and nothing more. "Optimal" means
  optimal for `profiles.ts`. Re-tune by simulating matches once the engine is stable, then rerun `calibrate.ts`.
- **Fit is additive.** No synergies within a player (beyond prereqs and the one-serve rule), none between
  players (a route-running hitter is worth more with a Playcalling setter), no diminishing returns on stats.
- **Search is heuristic above the knapsack.** The knapsack is exact; the stat-mover beam matched an exhaustive
  search on every small-budget case tested (12 AP or less) but is unproven at 25-36 AP; the chip assignment
  is local search (see the perturbation test in the report). The two physical assignments are both tried.
- **Short jumpers win.** With the v.3 Height -> Vertical modifier, a roll point on Height adds 2.6 cm of
  standing reach and removes 3 cm of jump (outside height rolls 10-13), so the low roll nearly always goes
  to Height and middles come out around 170-180 cm. That is the rules as coded, not a builder bug, but the
  engine should say whether raw height matters anywhere.
- **Creation-time only.** No level-ups, no Interhigh growth, no yearly-only abilities. NPC third-years are
  third-years as rolled at creation (more AP), not characters grown over three seasons.
- **Flavour abilities are never bought**, including Bully, which in the data is a real stat mover
  (+0.25 to any stat for 2 AP with no Stamina cost, second-years and up).
- **Left-handedness (12% of seeds) and the per-student taste jitter are inventions of this POC** to stop every
  hitter taking Left Handed and every setter being a clone. Set `styleJitter: 0` for the pure optimum.
- **Ratings are z-scores per position** from 400 random seeds on the neutral profile. They compare a student
  across positions, but they depend heavily on school year (AP), and libero ratings run a little high for
  students with poor physical rolls because the libero fit ignores reach.
- **Squad assignment only knows slots.** It does not consider handedness mix, captaincy, or who serves well.
  Lineup order is fixed (S in court position 1); no serve-order or matchup optimisation; the libero swap for
  back-row middles is left to the engine.
- **Strength is recruitment luck.** "Weak" is the bottom 15 of 45 random candidates by best rating, so a weak
  school can still contain a strong individual at an unneeded position, and bands overlap between seeds.
- **Names** come from original part lists with a blocklist of the manga's well-known family, given and
  school names; they have not been checked against the full cast list.
- **Runtime** is 50-100 ms per full build (see the report); `suggestPositions` on 15 students does 75 builds
  (2-6 s). Use `effort: 'fast'` for the matrix if that is too slow in a UI thread, or run it in a worker.
