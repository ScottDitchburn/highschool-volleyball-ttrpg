# Builder quality report

300 seeds per position (`qr-0001` ... ), fit measured on the neutral (balanced, un-jittered) profile.

## Headline

| Pos | optimiser fit | greedy fit | naive fit | random fit | gain vs greedy | gain vs naive | gain vs random | beats greedy / naive | ms/build (mean / p95) |
|---|---|---|---|---|---|---|---|---|---|
| S | 43.72 | 39.75 | 31.21 | 26.15 | +3.97 | +12.5 | +17.56 | 83.33% / 100% | 72.26 / 165.42 |
| WS | 44.42 | 41.16 | 32.26 | 28.77 | +3.27 | +12.17 | +15.66 | 98.67% / 100% | 71.88 / 157.62 |
| OP | 44.7 | 42.85 | 33.17 | 29.14 | +1.85 | +11.52 | +15.56 | 91.67% / 100% | 73.29 / 161.8 |
| MB | 33.74 | 31.63 | 23.72 | 17.64 | +2.11 | +10.02 | +16.1 | 85% / 100% | 58.25 / 129.28 |
| Li | 41.97 | 34.96 | 30.45 | 25.37 | +7.01 | +11.52 | +16.6 | 96.33% / 100% | 48.2 / 113.16 |

- Legality: 0 of 1500 optimiser builds failed the repo's prereq / AP checks; 0 of 4500 baseline builds did.
- Runtime, full effort: mean 64.78 ms, p95 148.8 ms, max 339.8 ms. Fast effort: mean 19.98 ms, p95 43.57 ms.
- Fast effort vs full effort: worse in 19.13% of builds, mean fit loss 0.11.
- Beam search vs exhaustive search over stat-mover purchases (budgets <= 12 AP, fixed chip assignment): optimal in 60/60, max gap 0.
- Chip assignment stress test (150 random 1-3 swap re-assignments per case): beaten in 29/80 cases, max gap 0.9 fit points.
- Deterministic (same seed + position twice): true.
- App import: adoptCharacter accepted 200/200 generated characters; 0 were altered by the app's migrations.

## S - Setter

Fit by school year (optimiser / naive): Y1 39.6 / 30.35 (n=111), Y2 44.02 / 31.37 (n=100), Y3 48.51 / 32.12 (n=89). Worse than naive in 0 builds, worse than greedy in 19. With the per-student style jitter switched off the optimiser averages 43.78 (jitter costs 0.07 fit) and is worse than greedy in 0 builds.

| Metric | mean | p10 | p50 | p90 | min | max |
|---|---|---|---|---|---|---|
| Set | 3.53 | 3.5 | 3.5 | 3.75 | 2.75 | 4 |
| IQ | 3.08 | 3 | 3 | 3.25 | 2 | 4 |
| Speed | 2.84 | 2.5 | 2.75 | 3.25 | 2.25 | 3.75 |
| Serve | 2.68 | 2.5 | 2.75 | 3 | 1.75 | 3.5 |
| Stamina | 2.49 | 2 | 2.5 | 3 | 1.75 | 3.5 |
| Height cm | 175.83 | 166 | 176 | 186 | 160 | 198 |
| Spike reach cm | 320.1 | 305 | 320.2 | 337.2 | 282.6 | 350.2 |
| Block reach cm | 306.4 | 292.4 | 305.4 | 320.9 | 271.8 | 333.6 |
| Abilities per build | 5.49 | 4 | 5 | 7 | 3 | 10 |

AP unspent: mean 0; 0 left in 99.67%, 1 left in 0.33%, 2+ left in 0% (max 1).

Variety: 81 distinct ability sets (207 counting tiers) in 300 builds; most common set 10.67%; mean Jaccard distance between two builds 0.43 (0.4 within the same school year).

| Ability | bought in | mean tier / copies |
|---|---|---|
| Setting Form | 98% | 2.08 |
| Athletic Setting | 94% | 2.21 |
| Playcalling | 88.67% | 2.1 |
| Setter Dumps | 68.33% | 1.65 |
| Jump Float Serve | 62.33% | 1.69 |
| Quick Learner | 53.67% | 1.33 |
| Mental Fortitude | 29% | 1.34 |
| Overhand Pass | 17.67% | 1 |
| Game Study | 13.67% | 1.07 |
| Rest | 9% | 1.19 |
| Hustle | 5.67% | 1.88 |
| Jump Serve | 5% | 2 |
| Captain Reliability | 2.67% | 1.75 |
| Left Handed | 1% | 1 |
| Training | 0.33% | 1 |
| Weight Lifting | 0.33% | 1 |

## WS - Wing Spiker

Fit by school year (optimiser / naive): Y1 40.86 / 30.45 (n=111), Y2 44.75 / 32.75 (n=100), Y3 48.51 / 33.96 (n=89). Worse than naive in 0 builds, worse than greedy in 2. With the per-student style jitter switched off the optimiser averages 44.55 (jitter costs 0.13 fit) and is worse than greedy in 0 builds.

| Metric | mean | p10 | p50 | p90 | min | max |
|---|---|---|---|---|---|---|
| Spike | 3.36 | 3 | 3.25 | 3.75 | 2.75 | 4 |
| Pass | 2.83 | 2.25 | 2.75 | 3.25 | 1.75 | 3.75 |
| Power | 2.64 | 2.25 | 2.75 | 3.25 | 1.75 | 3.75 |
| Serve | 2.62 | 2.25 | 2.75 | 3 | 1.5 | 3.75 |
| Stamina | 2.28 | 2 | 2.25 | 3 | 2 | 3.25 |
| Height cm | 175.71 | 166 | 176 | 186 | 160 | 198 |
| Spike reach cm | 320.13 | 305 | 320.2 | 337.2 | 282.6 | 350.2 |
| Block reach cm | 306.4 | 292.4 | 305.4 | 320.9 | 271.8 | 333.6 |
| Abilities per build | 6.17 | 5 | 6 | 8 | 3 | 10 |

AP unspent: mean 0.05; 0 left in 94.67%, 1 left in 5.33%, 2+ left in 0% (max 1).

Variety: 94 distinct ability sets (203 counting tiers) in 300 builds; most common set 10%; mean Jaccard distance between two builds 0.39 (0.35 within the same school year).

| Ability | bought in | mean tier / copies |
|---|---|---|
| Backrow Attack | 99% | 1.7 |
| Route Running (WS) | 99% | 2.51 |
| Hitting Angles | 97.67% | 1.57 |
| Out of System Hitting | 79% | 1.31 |
| Tooling the Block | 65.33% | 2.02 |
| Jump Float Serve | 64.67% | 1.71 |
| Overhand Pass | 38.67% | 1 |
| Mental Fortitude | 17% | 1.53 |
| Block Breaker | 15% | 2.13 |
| Jump Serve | 14.67% | 2.2 |
| Game Study | 9.67% | 1.07 |
| Rest | 6% | 1.06 |
| Quick Learner | 5.67% | 1 |
| Hustle | 3% | 1.89 |
| Captain Reliability | 1.67% | 1.4 |
| Left Handed | 0.67% | 1 |

## OP - Opposite

Fit by school year (optimiser / naive): Y1 41 / 31.61 (n=111), Y2 45.01 / 33.33 (n=100), Y3 48.96 / 34.94 (n=89). Worse than naive in 0 builds, worse than greedy in 18. With the per-student style jitter switched off the optimiser averages 44.84 (jitter costs 0.14 fit) and is worse than greedy in 0 builds.

| Metric | mean | p10 | p50 | p90 | min | max |
|---|---|---|---|---|---|---|
| Spike | 3.36 | 3 | 3.25 | 3.75 | 2.75 | 4 |
| Power | 2.96 | 2.5 | 3 | 3.5 | 2 | 4 |
| Block | 2.58 | 2.25 | 2.75 | 3 | 1.75 | 3.75 |
| Serve | 2.75 | 2.5 | 2.75 | 3 | 1.75 | 3.5 |
| Stamina | 2.39 | 2 | 2.25 | 3 | 2 | 3.25 |
| Height cm | 175.71 | 166 | 176 | 186 | 160 | 198 |
| Spike reach cm | 320.13 | 305 | 320.2 | 337.2 | 282.6 | 350.2 |
| Block reach cm | 306.4 | 292.4 | 305.4 | 320.9 | 271.8 | 333.6 |
| Abilities per build | 5.95 | 4 | 6 | 8 | 3 | 9 |

AP unspent: mean 0.02; 0 left in 97.67%, 1 left in 2.33%, 2+ left in 0% (max 1).

Variety: 119 distinct ability sets (232 counting tiers) in 300 builds; most common set 6.33%; mean Jaccard distance between two builds 0.45 (0.43 within the same school year).

| Ability | bought in | mean tier / copies |
|---|---|---|
| Backrow Attack | 100% | 1.64 |
| Hitting Angles | 98% | 1.73 |
| Out of System Hitting | 85.33% | 1.52 |
| Route Running (WS) | 84% | 1.96 |
| Tooling the Block | 54% | 1.98 |
| Jump Float Serve | 39% | 1.58 |
| Block Breaker | 37.33% | 2.29 |
| Jump Serve | 36% | 2.25 |
| Mental Fortitude | 19% | 1.35 |
| Quick Learner | 12.67% | 1.11 |
| Game Study | 12.33% | 1.05 |
| Left Handed | 7.67% | 1 |
| Rest | 5% | 1 |
| Read Block | 2% | 2 |
| Captain Reliability | 1.67% | 1.6 |
| Weight Lifting | 1% | 1 |
| Aggressive Spiker | 0.33% | 1 |

## MB - Middle Blocker

Fit by school year (optimiser / naive): Y1 30.54 / 22.21 (n=111), Y2 33.76 / 23.61 (n=100), Y3 37.7 / 25.71 (n=89). Worse than naive in 0 builds, worse than greedy in 24. With the per-student style jitter switched off the optimiser averages 33.8 (jitter costs 0.06 fit) and is worse than greedy in 0 builds.

| Metric | mean | p10 | p50 | p90 | min | max |
|---|---|---|---|---|---|---|
| Block | 3.41 | 3.25 | 3.25 | 3.75 | 2.25 | 4 |
| Spike | 3 | 2.25 | 3 | 3.25 | 2 | 3.75 |
| Speed | 2.83 | 2.5 | 2.75 | 3.25 | 2.5 | 3.75 |
| IQ | 2.72 | 2.5 | 2.75 | 3 | 2.5 | 3.5 |
| Stamina | 2.41 | 1.75 | 2.25 | 3 | 1.75 | 3.5 |
| Height cm | 189.71 | 178 | 190 | 200 | 164 | 210 |
| Spike reach cm | 309.31 | 295.2 | 308.4 | 322.6 | 279.2 | 345.4 |
| Block reach cm | 299.95 | 287.5 | 300.3 | 313.4 | 269.3 | 334.2 |
| Abilities per build | 4.89 | 3 | 5 | 7 | 2 | 9 |

AP unspent: mean 0.04; 0 left in 96%, 1 left in 4%, 2+ left in 0% (max 1).

Variety: 87 distinct ability sets (193 counting tiers) in 300 builds; most common set 9.33%; mean Jaccard distance between two builds 0.46 (0.41 within the same school year).

| Ability | bought in | mean tier / copies |
|---|---|---|
| Route Running (MB) | 100% | 2.71 |
| Read Block | 99% | 2.4 |
| Jump Float Serve | 72% | 1.64 |
| Hitting Angles | 64.33% | 1.04 |
| Mental Fortitude | 38% | 1.39 |
| Growth Spurt | 38% | 1 |
| Double Jump | 27% | 2.94 |
| Footage Maestro | 23.67% | 1.07 |
| Tooling the Block | 10.33% | 1.45 |
| Captain Reliability | 6.33% | 1.89 |
| Standing Block | 3.67% | 1 |
| Game Study | 1.67% | 1 |
| Rest | 1.67% | 1 |
| Jump Serve | 1.33% | 2 |
| Left Handed | 0.67% | 1 |
| Quick Learner | 0.67% | 1.5 |
| Swing Block | 0.67% | 1 |
| Out of System Hitting | 0.33% | 1 |

## Li - Libero

Fit by school year (optimiser / naive): Y1 39.49 / 30.56 (n=111), Y2 42.03 / 30.31 (n=100), Y3 44.99 / 30.48 (n=89). Worse than naive in 0 builds, worse than greedy in 0. With the per-student style jitter switched off the optimiser averages 42.02 (jitter costs 0.05 fit) and is worse than greedy in 0 builds.

| Metric | mean | p10 | p50 | p90 | min | max |
|---|---|---|---|---|---|---|
| Dig | 3.15 | 3 | 3 | 3.5 | 2.5 | 4 |
| Pass | 2.85 | 2.5 | 2.75 | 3.5 | 2 | 4 |
| Speed | 3.31 | 3.25 | 3.25 | 3.5 | 2.25 | 4 |
| IQ | 2.56 | 2.25 | 2.5 | 2.75 | 1.75 | 3.25 |
| Stamina | 2.71 | 2 | 3 | 3 | 2 | 4 |
| Height cm | 175.71 | 166 | 176 | 186 | 160 | 198 |
| Spike reach cm | 320.13 | 305 | 320.2 | 337.2 | 282.6 | 350.2 |
| Block reach cm | 306.4 | 292.4 | 305.4 | 320.9 | 271.8 | 333.6 |
| Abilities per build | 4.65 | 3 | 5 | 6 | 2 | 7 |

AP unspent: mean 0.11; 0 left in 89%, 1 left in 11%, 2+ left in 0% (max 1).

Variety: 42 distinct ability sets (160 counting tiers) in 300 builds; most common set 19.33%; mean Jaccard distance between two builds 0.37 (0.34 within the same school year).

| Ability | bought in | mean tier / copies |
|---|---|---|
| Overhand Pass | 100% | 1 |
| Hustle | 98% | 3.03 |
| Block Follow | 95% | 2.98 |
| Mental Fortitude | 60% | 2.85 |
| Rest | 42% | 1.72 |
| Emergency Setting | 24.33% | 2.36 |
| Weight Lifting | 19.33% | 1.1 |
| Quick Learner | 12.67% | 1.11 |
| Footage Maestro | 6.67% | 1 |
| Captain Reliability | 4.33% | 1.85 |
| Form Reading | 1.67% | 1 |
| Training | 0.33% | 1 |
| Game Study | 0.33% | 1 |
