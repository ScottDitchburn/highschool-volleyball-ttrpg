# Volleyball Manager match engine (proof of concept, v0.1.0)

> **Current rules (2026-11-23).** Where the sections below differ, these win; the rest of this file still describes the first 2d12 tuning.
>
> - **Check:** keep-highest 2d20 + 1 x stat + modifiers (`dice: { model: 'kh2dN', sides: 20 }`). Bands and flat modifiers are still written on the keep-highest 2d12 scale; the d20 roll is mapped onto it, so one engine unit is about 1.67 d20 points. `engine/history.mjs` converts everything back to real d20 points for display.
> - **Serve faults and hitting errors:** kept d20 + stat at or under `faceLine(line, 20) + errors.offset` (`errors.mode: 'skill'`; `'die'` restores the kept-die-only rule, `'score'` counts every modifier). Lab: `integration/errors.mjs`.
> - **Height against tempo:** `params.height` (partial jump by tempo, reach doubled on quicks, standing-height bonus on the quick block and the middle's read). Lab: `integration/height.mjs`.
> - **Tactics:** two rock-paper-scissors pairs, `offencePlan` quick/wide/combo against `blockPlan` commit/spread/bunch and `servePlan` power/short/target against `receivePlan` deep/forward/shield (`params.plans`; `plans.enabled: false` restores the old serveRisk / blockScheme / serveTarget / tempo dials). Labs: `integration/rps.mjs`, `integration/rps-schools.mjs`.
> - **Match history:** `engine/history.mjs` builds the short / expanded rows; `integration/history-view.mjs` renders them.

Touch-by-touch, dice-driven volleyball match simulation. Plain Node 20+ ESM, zero dependencies.

```bash
node run-match.mjs teamA.json teamB.json my-seed --out match.json --txt match.txt   # two SimTeam files + seed
node run-match.mjs --seed demo --bestOf 5 --out match.json --txt match.txt          # generated teams
node montecarlo.mjs 4000      # calibration scorecard -> out/calibration.json
node experiments.mjs 1        # experiments E1-E6 -> out/experiments.json (about 20 min; 0.1 for a quick pass)
node experiments.mjs 2 E4     # re-run selected blocks only (E1,E2,E3,E4,E5,serve,E6), merged into the JSON
node make-example.mjs         # re-pick out/example-match.json / .txt
node tune.mjs 800 '{"block":{"stuffAt":-3}}'   # scorecard with parameter overrides
```

| File | Purpose |
| --- | --- |
| `engine.mjs` | `simulateMatch(teamA, teamB, { seed, bestOf, params, log })` |
| `params.mjs` | `PARAMS`: every tunable (bands, bonuses, AI weights). `params` overrides are deep-merged. |
| `abilities.mjs` | `ABILITIES`: the one table holding every ability effect |
| `rng.mjs` | xmur3 string hash + mulberry32 |
| `teamgen.mjs` | random team generator, `cloneTeam`, `shiftStats`, `applyArchetype` |
| `montecarlo.mjs` | batch runner, metric derivation, calibration targets/scorecard |
| `experiments.mjs` | E1-E6 + serve profile |
| `commentary.mjs`, `run-match.mjs`, `make-example.mjs`, `tune.mjs` | text dump, CLI, example picker, tuning probe |
| `out/` | `example-match.json`, `example-match.txt`, `example-teams.json`, `calibration.json`, `experiments.json` (+ `.log` console tables) |

`simulateMatch` is deterministic: same seed + same inputs = identical JSON. `log: false` skips rally/event
construction (box score and set scores only, same dice, same result) for Monte Carlo.

## Input

```
SimPlayer = { id, name, number, position: 'S'|'WS'|'OP'|'MB'|'Li', year, heightCm, spikeReachCm, blockReachCm,
  stats: { Spike, Serve, Pass, Dig, Set, Block, Speed, Power, IQ, Stamina },
  abilities: { [abilityId]: tier } }          // unknown ids ignored, tiers clamped to the ability's max
SimTeam = { id, name, players: SimPlayer[], lineup: { rotation: [6 ids, index 0 = court position 1], libero: id|null, bench: ids },
  tactics: { serveRisk: 'safe'|'normal'|'aggressive', blockScheme: 'read'|'commit'|'stack',
             serveTarget: 'weakest'|'ace'|'zone', tempo: 'fast'|'balanced'|'high' } }
```

Missing stats default to 2.5, missing tactics to normal/read/weakest/balanced. The engine throws if `lineup.rotation`
is not 6 distinct known ids. Roles are read from `position`: the on-court `S` sets (fallback: best Set), the libero
replaces a back-row `MB`.

## Output (the UI contract)

```
{
  meta:   { seed, engineVersion, bestOf, K, dice },
  teams:  [ { id, name, tactics, lineup, players } x2 ],            // as given
  sets:   [ { n, target, score: [a,b], winner: 0|1, rallies: [ Rally ] } ],
  result: { setsWon: [a,b], winner: 0|1 },
  box:    { teams: [ { id, name, totals, derived, players: [ PlayerLine ] } x2 ], match: {...} }
}
Rally = { n, scoreBefore: [a,b], scoreAfter: [a,b], servingTeam: 0|1,
          court: [ [6 ids, court positions 1..6, team 0], [.. team 1] ],   // after libero swaps and subs, at the serve
          events: [ Event ], winner: 0|1,
          reason: 'ace'|'reception_error'|'serve_error'|'kill'|'stuff_block'|'attack_error'|'ball_handling'|'rally_cap',
          netCrossings, contacts, attacks }
```

Court index 0 = position 1 (server, back right), 1 = position 2 (front right), 2 = position 3 (front middle),
3 = position 4 (front left), 4 = position 5, 5 = position 6. Front row = indices 1, 2, 3.

`reason` notes: `ace` = untouched, `reception_error` = shanked serve (the server is credited an ace for both);
`kill` covers clean kills, block-outs (tool) and overpass kills; `rally_cap` only fires at 60 net crossings (never
observed).

### Event

Every event has: `type`, `team` (0|1, the acting team), `player` (id or null), `roll`, `vs`, `margin`, `outcome`, `text`.

```
Roll = { dice: [d1, d2], kept, stat, statValue, k, statBonus, mods: [{ label, value }], total }
```

`total = kept + statBonus + sum(mods.value)` where `statBonus = k * statValue` (rounded to 2 dp; tolerance 0.02).
A fixed difficulty is the same shape with `dice: []`, `stat: 'Set DC' | 'Cover DC'`, and `total` = the DC
(its `mods` explain the DC on top of the base). `margin` = `roll.total - vs.total`, i.e. from the acting player's
point of view (negative on a `receive` means the serve won by that much). `text` is one commentary sentence.

| type | acting team/player | roll / vs | extra fields | outcomes |
| --- | --- | --- | --- | --- |
| `rotation` | team that sided out; new server | none | `rotation` (6 ids) | `rotate` |
| `libero_swap` | team; libero | none | `in`, `out`, `replaced` | `libero_in`, `libero_out` |
| `substitution` | team; player coming in | none | `out`, `reason` (`pinch server`, `pinch server returns`, `fatigue`) | = reason |
| `timeout` | team calling it | none | | `timeout` |
| `serve` | server | Serve check, `vs: null` | `serveType` (`float`, `jump-float`, `jump`), `serveRisk`, `target`, `targetMode`, `faultAt` | `fault`, `in` |
| `receive` | receiver | Pass check vs the serve roll | `passGrade` (4..-1), `passSymbol`, `passName`, `far` | `perfect`, `good`, `medium`, `poor`, `overpass`, `overpass_tight`, `shank`, `ace` |
| `set` | setter (or emergency setter) | Set check vs `Set DC` (null for a dump) | `emergency`, `passGrade`, `passSymbol`, `effectiveGrade`, `athleticUpgrade`, `liveOptions: [{ player, route, tempo, backRow }]`, `threats`, `chosen`, `setQuality` | `perfect`, `ok`, `poor`, `ball_handling_error`, `dump` |
| `block_read` | defending team; reading middle | Read check (IQ/Speed) vs Disguise check (Set/IQ) | `tempo`, `scheme`, `deception: { threats, routes, optionBonus, variety, settingForm, combo, tempoBonus, total }`, `thresholds`, `blockers` (ids), `blockerCount`, `late`, `wellFormed`, `doubleJump`, `guess`, `middleHeld` | `N_blockers` |
| `attack` | attacker | Spike check (Set for a dump), `vs: null` | `route`, `tempo`, `shot` (`power`, `angle`, `tool`, `tip`, `dump`), `setQuality`, `passSymbol`, `blockers`, `blockersFaced`, `errorAt` | `in`, `error` |
| `block` | defending team; lead blocker | Block check vs the attack roll | `blockers` | `stuff`, `soft_touch`, `deflection`, `tool`, `clean` |
| `cover` | attacking team; coverer | Dig check vs `Cover DC` | `passGrade`, `passSymbol` when covered | `covered`, `not_covered` |
| `dig` | defending team; digger | Dig check vs heat (the attack roll + heat mods) | `passGrade`, `passSymbol`, `passName`, `far` | `kill`, `overdig`, `perfect`, `good`, `medium`, `poor` |
| `freeball` | team sending it | none | | `freeball` |

Pre-rally events (`rotation`, `substitution`, `timeout`, `libero_swap`) are the first events of the rally they precede.
Routes: `high-outside`, `high-right`, `go`, `fast-right`, `cut-in`, `A`, `B`, `C`, `slide`, `minus`, `pipe`, `bic`, `D`,
`dump`, `overpass`. Tempo: 0 = minus tempo, 1 = 1st tempo, 2 = 2nd tempo, 3 = high ball.

### Quality scale (receptions and digs)

| grade | symbol | name | what the offence can run |
| --- | --- | --- | --- |
| 4 | `#` | perfect | everything |
| 3 | `+` | good | everything; 1st-tempo sets +1.5 DC, combo bonus halved |
| 2 | `!` | medium | pins (high or fast), pipe, D; no quick, no bic, no dump |
| 1 | `-` | poor | high balls to front-row pins only, counted as ONE threat; `far: true` (worse half) forces an emergency setter |
| 0 | `/` | overpass | ball goes back over |
| -1 | `=` | error | point |

### Box score

`PlayerLine`: `serves, aces, serveErrors, rec: { '#','+','!','-','/','=' }, sets, assists, setErrors, att, kills,
attErrors, blocked, hittingEff, stuffs, blockTouches, digs, points, fatigueLoad`.

Team `totals` (raw counts): points, pointsOnServe, pointsByReason, serves/aces/serveErrors, `rec`, `serveByType`
(`n, err, ace, bp`), sideout (`so / soOpp`), first-ball (`fbKill / fbOpp`, `fbsoIncl`), `soByGrade`, sets/assists/
setErrors/setQuality/emergencySets/freeballs, att/kills/attErrors/blocked/continues, stuffs/blockTouches/digs/covers,
`killByGrade`, `killByBlockers`, `killByTempo`, `soKillByTempo`, `killByPos`, `quickAtt`, `pinAtt` (each `{ att, kills, err, blocked }`),
`blockersBy` (blockers-faced histograms for five reference situations), quickLive/quickSet/held/heldOpp,
optionsN/optionsSum/routesSum/optionsByGrade, shots, subs, timeouts. Team `derived`: sideoutPct, firstBallSideoutPct
(first-attack kills / in-play receptions), firstBallSideoutInclServeErrorsPct, killPct, hittingEff, killPctByGrade,
killPctByBlockers, avgLiveOptions (threats), avgLiveRoutes. `box.match`: rallies, netCrossings, contacts, attacks,
ralliesNoAttack, ralliesEndFirstAttack, rallies2plus, rallies4plus, longestRally, avgContacts, avgNetCrossings.

## Rules as implemented

### Check

`total = keepHighest(2d12) + K * stat + modifiers`, **K = 0.5** (see the note on K below). Opposed checks compare
totals and the margin picks a band. Two automatic modifiers can appear on any check: `fatigue` and `clutch`.

### 1. Serve

Serve type is chosen from what the server owns: jump serve if owned (jump float instead when `serveRisk` is `safe`
and both are owned), else jump float, else standing float. Serve total = roll + K*Serve + type power + risk.
**Fault when the kept die <= the fault line.**

| type | power | fault line (kept die <=) |
| --- | --- | --- |
| standing float | 0 | 2 (2.8%) |
| jump float, tier 1-5 | 0.7 + 0.2/tier | 4, 4, 4, 3, 3 (11.1% -> 6.3%) |
| jump serve, tier 1-5 | 1.7 + 0.15/tier + K*0.5*(Power-2.5) | 6, 6, 5, 5, 5 (25% -> 17.4%) |

`serveRisk`: safe = power -0.6, fault line -1; aggressive = power +0.75, fault line +1. A timeout ices the next
serve only: -1.0.

Target: 15% of serves find a non-primary passer (random non-setter). Otherwise the server hits his intended target
with probability `clamp(0.5 + 0.15*(Serve-2.5) - 0.1 if jump serve, 0.2, 0.9)`, else a random primary passer
(libero + wing spikers). Intended target by `serveTarget`: `weakest` = lowest effective Pass; `ace` = a seam (the
weaker of two adjacent passers at -0.7; on a miss the serve goes to the best passer); `zone` = the front-row wing
spiker (a first-contact attacker loses his fast routes and hits at -0.25).

### 2. Receive

Pass total = roll + K*Pass (+0.6 `overhand-pass` vs float and jump float). Margin m = serve - pass:

| m >= | result |
| --- | --- |
| 8.0 | clean ace (`=`) |
| 6.85 | shank, ace (`=`) |
| 6.75 | tight overpass (`/`): the serving side's best front-row hitter attacks it at once, no block, +2 |
| 5.85 | overpass (`/`): free ball for the serving side |
| 4.5 | poor (`-`), far off the net |
| 3.1 | poor (`-`) |
| 0.95 | medium (`!`) |
| -2.1 | good (`+`) |
| else | perfect (`#`) |

### 3. Set selection

The setter sets unless he took first contact or the pass/dig is `-` far: then an emergency setter (best
`emergency-setting` tier, else the libero, else best Set; never the first-contact player) bump-sets a high ball.
`athletic-setting`: chance 10% + 12%/tier to treat the ball as one tier better (or to reach a far `-` ball).
Free balls and overpasses enter as `#`.

Live options (grade = effective grade):

| route | who | tempo | needs |
| --- | --- | --- | --- |
| high-outside | front-row WS | 3 | always |
| high-right | front-row OP | 3 | always |
| go / fast-right | front-row WS / OP | 2 | grade >= `!`, `route-running-ws` >= 1, not the first-contact player |
| cut-in | front-row WS | 2 | grade >= `!`, `route-running-ws` >= 3 |
| A quick | front-row MB | 1 | grade >= `+` |
| B (31) / C (back quick) / slide | front-row MB | 1 | grade >= `+`, `route-running-mb` >= 1 / 2 / 3 |
| minus tempo | front-row MB | 0 | grade `#`, `route-running-mb` 4, setter Set >= 3.5 |
| pipe | back-row WS | 2 | grade >= `!`, `backrow-attack` >= 1 |
| bic | back-row WS | 1 | grade >= `+`, `backrow-attack` 2 |
| D | back-row OP | 3 on `!`, 2 on `+`/`#` | grade >= `!`, `backrow-attack` >= 1 |
| dump | setter (front row) | 1 | grade >= `+`, `setter-dumps` >= 1, real setter setting |

Emergency sets only get the two high pin balls. No attacker available = free ball over.

Setter AI: softmax over `1.8*Spike + tempo value (minus 1.2, 1st 0.4, 2nd 0.8, high 0) - 0.8 if back row
+ tactics.tempo bias (fast: +0.8 on tempo <= 2, high: +0.8 on high balls) - 0.6 for a quick off '+' + attacker fatigue`,
dump = `1.8*Set - 3`; temperature `1.6 - 0.25*(IQ-2.5)`.

Set check: roll + K*Set (+0.5/tier `emergency-setting` on emergency sets) vs
`DC = 4.1 + pass (# 0, + 1, ! 2.5, - 2.5) + route (high-outside 0, high-right 0.5, D/go/pipe 1, fast-right/cut-in/A 1.5,
B/C/slide/bic 2, minus 3) + 1.5 for a 1st-tempo set off '+' + 0.5 when stretched by athletic-setting
+ tactics.tempo (fast +0.5, high -0.5)`. Margin >= 6 perfect, >= 0 ok, else poor. Ball-handling error when the kept
die <= 1 (<= 2 on an emergency set). A poor emergency set becomes a free ball over.

### 4. Block read

Threats = distinct attackers with a live route (1 on a `-` ball). Disguise check = roll + K*(setter Set+IQ)/2 +

| deception modifier | value |
| --- | --- |
| threats 1 / 2 / 3 / 4 / 5+ | -2.5 / -0.5 / +1.5 / +3 / +4 |
| route variety | +0.4 per route beyond one per attacker, cap +1.2 (grade >= `!`) |
| `setting-form` | +0.3 per tier (real setter only) |
| combo (`playcalling` 1/2/3: X / tandem / time-lag, needs >= 2 attackers on tempo <= 2 routes) | +1 / +1.5 / +2, halved off `+` |
| tempo of the chosen set | minus +3, 1st +2, 2nd +1, high 0 |
| set quality | poor -2, perfect +0.5 |

Read check = roll + K*(middle blocker IQ+Speed)/2 + 0.3/tier `read-block` + scheme + guess.
`blockScheme`: commit = +4.5 when the set is a middle quick, -2 otherwise; stack = +2 when the set goes to the
opponent's best front-row spiker, -2 otherwise. `guess-blocking` (only used when the deception total is >= 3):
coin flip +3 / -3.

Blockers = number of thresholds the margin r = read - disguise reaches:

| tempo | 1 blocker | 2 blockers | 3 blockers |
| --- | --- | --- | --- |
| minus | r >= -10.6 | r >= -0.6 | never |
| 1st | r >= -11.1 | r >= -1.6 | never |
| 2nd | r >= -12.1 | r >= -4.1 | r >= 4.9 |
| high | always | r >= -5.4 | r >= 4.9 |

The last blocker is **late** when r is within 3 of the last threshold reached (block -1.5); the block is **well
formed** when r is 4 or more past it (block +1). A dump faces at most 1. `double-jump`: when fewer than 2 arrived,
15%/tier chance the middle adds himself as a late blocker. Who blocks: the pin blocker opposite the attack, then the
middle, then the far pin; middle-lane attacks (quicks, pipe, bic, dump, cut-in) get the middle first.
(Deviation from the brief: 2 blockers on a quick is possible for anyone on a big read, matching the 10/65/25/0
target distribution, rather than only with double-jump or a commit.)

### 5. Attack vs block

Shot AI (weights): power 1.0 (+0.4 vs a single block), angle 0.45, tool 0.25 (0.5 vs 2+), tip 0.06 (+0.6 on a poor
set, +0.25 vs a triple); each owned shot ability adds `0.3 * tier * (1 + 0.2*(IQ-2.5))`. No block up = power.

Attack total = roll + K*Spike (K*Set for a dump) +

| modifier | value |
| --- | --- |
| set quality | poor -2, ok 0, perfect +1 |
| `-` pass (out of system) | -0.25 |
| `out-of-system-hitting` on a `-` pass or poor set | +0.25/tier |
| back-row attack | -0.5 at `backrow-attack` 1, 0 at tier 2 |
| first-contact player attacking | -0.25 |
| `route-running-mb` on quicks / `route-running-ws` on front-row 2nd tempo | +0.1/tier |
| `left-handed` | right side +0.4, left side -0.25, dump +0.5 |
| reach (vs a block, not on tips/dumps) | +0.25 per 10 cm of spike reach over the best blocker's block reach, clamp -0.75..+1 |
| power shot vs a block | +0.2/tier `block-breaker` |
| angle shot vs a block | +1, +0.2/tier `hitting-angles` |
| tool shot vs a block | -0.5 untrained, or +0.1/tier `tooling-the-block` |
| `setter-dumps` on a dump | +0.3/tier |
| tight overpass | +2 |

**Unforced error when the kept die <=** 5 (poor set) / 4 (ok) / 3 (perfect); angle shot without `hitting-angles` +1;
tip -3; dump 2; overpass 2.

Block (skipped for tips and when nobody is up) = roll + K*Block of the best blocker present - 0.6 base
+ blockers (1: +0.2, 2: +0.3, 3: +1.9) + tempo (minus -3.2, 1st -2.5, 2nd -1, high 0) - 1.5 late + 1 well formed
+ 0.5 `swing-block` in a multi-block. Margin bm = attack - block:

| bm | result |
| --- | --- |
| <= -3.35 | stuff -> cover check |
| <= -1.2 | soft touch: heat -3.5 |
| < 1.6 | deflection: heat -1; a **tool shot** in this zone is a block-out kill (zone extends 0.2/tier below -1.2 with `tooling-the-block`) |
| >= 1.6 | clean past the block |

Cover: best `block-follow` tier (else libero / best Dig), roll + K*Dig + 0.5/tier `block-follow` + 0.15/tier `hustle`
vs DC 13.75 + stuff depth. Success keeps the ball with the attacking side (`!`, or `+` at margin >= 4).

### 6. Dig

Heat = the attack total (same dice) + shot (power 0, angle -1, tool -1.5, tip -5, dump -1.5) + K*0.5*(Power-2.5)
+ block effect (soft -3.5, deflection -1) + 1.4 open net (no blockers) + tempo (minus +1.8, 1st +1.2, 2nd +1.3)
+ 0.5 per net crossing past 10. Digger: weighted pick among the back row (Li 1.6, WS 1.0, OP 0.9, MB 0.8, S 0.5)
and non-blocking front-row players (0.35; 1.2 on tips/dumps). Dig total = roll + K*Dig + K*0.3*(Speed-2.5)
+ 0.2/tier `hustle` + 0.5 `form-reading` (vs power/angle) + 0.45 per blocker up. Margin dm = heat - dig:

| dm >= | result |
| --- | --- |
| -0.25 | kill |
| -0.6 | overdig (`/`): free ball back to the attacking side |
| -2.2 | poor (`-`), far |
| -3.6 | poor (`-`) |
| -6.0 | medium (`!`) |
| -8.5 | good (`+`) |
| else | perfect (`#`) |

A dug ball goes back to step 3 for the digging team.

### 7. Fatigue and clutch

Load per action: float serve 0.2, jump serve 0.6, receive 0.3, set 0.25, attack 1.0, block 0.7, dig 0.5. Above
`11 * Stamina` load a player takes -0.2 per started 7 load (max -0.8) on every check. Load halves between sets.
Clutch (either side within 5 of the set target and the gap <= 3, or 5+ net crossings in the rally):
`mental-fortitude` +0.1/tier to own checks; `captain-reliability` +0.05/tier to every teammate while on court.

### Match structure

Sets to 25, win by 2. Best-of-3 deciding set to 25 (`match.decidingSetPointsBo3`), best-of-5 fifth set to 15.
First serve by coin toss, alternating each set, coin toss again for the deciding set. Rotation on sideout. The
libero replaces the back-row MB, except the MB at position 1 while his team serves; he comes in when that serve run
ends, and never serves, attacks or blocks. Substitutions (6 per set): pinch server (bench player with serve value
>= +0.5 over the lineup's weakest server, at the start of that server's turn, a side within 5 of the target and the
gap <= 3; the starter returns when the serve is lost) and fatigue swap (same position, at fatigue -0.4 or worse).
A replaced starter only ever returns for the player who replaced him. Timeouts (2 per set): called by the receiving
team at every 3rd consecutive point of an opposing serving run.

### Ability table (`abilities.mjs`)

| ability (max tier) | effect |
| --- | --- |
| jump-serve (5) | jump serve: power 1.7 + 0.15/tier + K*0.5*(Power-2.5); fault line 6/6/5/5/5 |
| jump-float-serve (5) | jump float: power 0.7 + 0.2/tier; fault line 4/4/4/3/3 |
| read-block (5) | +0.3/tier on the Read check |
| guess-blocking (1) | coin flip +3 / -3 on the Read check when deception total >= 3 |
| double-jump (3) | 15%/tier to add himself as a late blocker when fewer than 2 arrived |
| swing-block (1) | +0.5 block in a multi-block |
| route-running-mb (4) | unlocks B (1), C (2), slide (3), minus tempo (4); +0.1/tier attack on quicks |
| route-running-ws (4) | unlocks go / fast-right (1), cut-in (3); +0.1/tier attack on front-row 2nd tempo |
| backrow-attack (2) | unlocks pipe, D (1), bic (2); -0.5 attack at tier 1, 0 at tier 2 |
| setting-form (3) | +0.3/tier deception |
| athletic-setting (5) | 10% + 12%/tier to play the ball as one tier better |
| emergency-setting (4) | preferred emergency setter, +0.5/tier on the emergency set |
| playcalling (3) | combos X / tandem / time-lag: +1 / +1.5 / +2 deception with 2+ fast attackers live (halved off `+`) |
| setter-dumps (5) | unlocks the dump; +0.3/tier |
| tooling-the-block (5) | tool shot: no untrained penalty, +0.1/tier, block-out zone +0.2/tier; chosen more often |
| hitting-angles (4) | angle shot: no extra error risk, +0.2/tier; chosen more often |
| block-breaker (5) | power shot vs a block +0.2/tier; chosen more often |
| out-of-system-hitting (4) | +0.25/tier on `-` passes and poor sets |
| hustle (4) | +0.2/tier dig, +0.15/tier cover |
| block-follow (4) | +0.5/tier cover; best tier on court covers |
| form-reading (1) | +0.5 dig vs power and angle shots |
| overhand-pass (1) | +0.6 receive vs float and jump float |
| mental-fortitude (5) | +0.1/tier own checks in the clutch |
| captain-reliability (5) | +0.05/tier to all teammates' checks in the clutch |
| left-handed (1) | +0.4 from the right side, -0.25 from the left, +0.5 on dumps |

## Note on K

The brief started at K = 3. A rally chains about five opposed checks and a team-wide stat edge applies to all of
them on serve and on receive, so sideout moves about 17 points each way per 1.0 of roll shift. Hitting the
sensitivity target (+0.25 on every stat = 62-72% of best-of-3s) needs **K about 0.5** on keep-highest 2d12; at K = 1
the same edge wins about 86%, at K = 3 about 99%. All bands were tuned at K = 0.5 and non-stat modifiers were scaled
to match (one ability tier is worth roughly 0.2-0.6 of a stat point on its check). `PARAMS.K` can be overridden;
bands are then shifted by `(K - K0) * ref[...]` (typical stat gap per check), which keeps base rates roughly centred
but does not rescale the non-stat modifiers.

## Definitions used in the metrics

- Sideout % = receiving-team points / serves received. Points on own serve % = 100 - sideout %.
- First-ball sideout % = first-attack kills by the receiving team / serves in play (serve errors excluded).
- Kill/error/blocked/continue % are per attack attempt (dumps and overpass kills included); blocked = stuffed and not covered.
- Net crossings count the serve, every attack attempt, free balls, overpasses, overdigs and covered blocks.
- Contacts count serve, pass, set, attack, block touch, dig, cover and the first touch on a free ball.
- Middle held/delayed = on sets away from a live middle quick, the opposing middle is absent from the block or is its late last arrival.
