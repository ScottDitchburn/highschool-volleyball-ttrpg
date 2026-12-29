# Volleyball Manager match engine (proof of concept, v0.1.0)

Touch-by-touch, dice-driven volleyball match simulation. Plain Node 20+ ESM, zero dependencies.

**One rule for every check:** roll 2d20, keep the higher die, add the stat, add modifiers. Opposed checks compare
totals and the margin picks an outcome band. Every band, modifier and ability value in `params.mjs` and
`abilities.mjs` is in real d20 points, so the numbers in the code are the numbers shown to the player.

```bash
node run-match.mjs teamA.json teamB.json my-seed --out match.json --txt match.txt   # two SimTeam files + seed
node run-match.mjs --seed demo --bestOf 5 --out match.json --txt match.txt          # generated teams
node montecarlo.mjs 3000      # realism scorecard and stat sensitivity -> out/calibration.json
node experiments.mjs 1        # E3 playbook, E4 ability worth, E5 old tactic dials, serve profile, E6 audit -> out/experiments.json
node experiments.mjs 2 E4     # re-run selected blocks only (E3,E4,E5,serve,E6), merged into the JSON
node tune.mjs 800 '{"block":{"stuffAt":-5}}'   # scorecard with parameter overrides
node autotune.mjs 1000 4      # coordinate search against the realism targets -> out/autotune.json
```

| File | Purpose |
| --- | --- |
| `engine.mjs` | `simulateMatch(teamA, teamB, { seed, bestOf, params, log })` |
| `params.mjs` | `PARAMS`: every tunable (bands, bonuses, AI weights). `params` overrides are deep-merged. |
| `abilities.mjs` | `ABILITIES`: the one table holding every ability effect |
| `history.mjs` | `buildHistory(match)`: the short / expanded match history rows the UI renders |
| `rng.mjs` | xmur3 string hash + mulberry32 |
| `teamgen.mjs` | random team generator, `cloneTeam`, `shiftStats`, `applyArchetype` |
| `montecarlo.mjs` | batch runner, metric derivation, realism targets / scorecard |
| `experiments.mjs` | E3-E6 + serve profile |
| `autotune.mjs`, `tune.mjs` | tuning search and single probe |
| `commentary.mjs`, `run-match.mjs`, `make-example.mjs` | text dump, CLI, example picker |
| `legacy-2d12scale/` | frozen copy of the first tuning (bands on the 2d12 scale) with its full rules write-up; only the decision trials in `integration/` use it |
| `out/` | `calibration.json`, `experiments.json`, `autotune.json`, example match files, console logs |

`simulateMatch` is deterministic: same seed + same inputs = identical JSON. `log: false` skips rally/event
construction (box score and set scores only, same dice, same result) for Monte Carlo.

## Input

```
SimPlayer = { id, name, number, position: 'S'|'WS'|'OP'|'MB'|'Li', year, heightCm, spikeReachCm, blockReachCm,
  stats: { Spike, Serve, Pass, Dig, Set, Block, Speed, Power, IQ, Stamina },
  abilities: { [abilityId]: tier },           // unknown ids ignored, tiers clamped to the ability's max
  choices?: { 'momentum-player': [stat, stat], flexibility: ['spin' | 'midair-rotation'],
              'teammate-chemistry': [teammate ids], antagonize: { target: opponent id, stat } } }
SimTeam = { id, name, players: SimPlayer[], lineup: { rotation: [6 ids, index 0 = court position 1], libero: id|null, bench: ids },
  tactics: { offencePlan: 'wide'|'quick'|'combo', blockPlan: 'commit'|'spread'|'bunch',
             servePlan: 'target'|'power'|'short', receivePlan: 'deep'|'forward'|'shield' },
  ai?: boolean }                              // true = computer-run: plans vary by set (plans.ai)
```

Every `choices` entry is optional. Defaults: Momentum Player uses the two stats the position leans on most
(S Set/IQ, WS Spike/Pass, OP Spike/Power, MB Block/Spike, Li Dig/Pass); Flexibility takes spin, then midair
rotation; Teammate Chemistry with no mutual partner does nothing; Antagonize targets the opponent's best Spike
(starters first, liberos skipped) whose IQ is below the antagonizer's, on Spike. A named Antagonize target with
IQ not below the antagonizer's gets no penalty. Missing stats default to 2.5, missing plans to wide / commit / target / deep (a neutral pairing on both sides). With `plans.enabled: false` the older dials (`serveRisk`, `blockScheme`, `serveTarget`, `tempo`) are read instead. The engine throws if `lineup.rotation`
is not 6 distinct known ids. Roles are read from `position`: the on-court `S` sets (fallback: best Set), the libero
replaces a back-row `MB`.

## Output (the UI contract)

```
{
  meta:   { seed, engineVersion, bestOf, dice },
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
Roll = { dice: [d1, d2], kept, stat, statValue, mods: [{ label, value }], total }
```

`total = kept + statValue + sum(mods.value)` (rounded to 2 dp; tolerance 0.02). Every number is in d20 points.
A fixed difficulty is the same shape with `dice: []`, `stat: 'Set DC' | 'Cover DC'`, and `total` = the DC
(its `mods` explain the DC on top of the base). `margin` = `roll.total - vs.total`, i.e. from the acting player's
point of view (negative on a `receive` means the serve won by that much). `text` is one commentary sentence.

| type | acting team/player | roll / vs | extra fields | outcomes |
| --- | --- | --- | --- | --- |
| `rotation` | team that sided out; new server | none | `rotation` (6 ids) | `rotate` |
| `libero_swap` | team; libero | none | `in`, `out`, `replaced` | `libero_in`, `libero_out` |
| `substitution` | team; player coming in | none | `out`, `reason` (`pinch server`, `pinch server returns`, `fatigue`) | = reason |
| `timeout` | team calling it | none | | `timeout` |
| `momentum` | owner's team; owner | none (1d`die` from the match RNG) | `die`, `face`, `stats`, `delta` (added to both stats for the match) | `up`, `down`, `even` |
| `antagonize` | antagonizer's team; antagonizer | none | `target`, `stat` | `antagonize` |
| `plans` | computer-run team; null | none | `set`, `plans` (the four plans for this set), `changes: [{ plan, from, to, reason: 'mix'\|'counter', answers? }]` | `plans` |
| `serve` | server | Serve check, `vs: null` | `serveType` (`float`, `jump-float`, `jump`), `serveRisk`, `target`, `targetMode`, `faultAt` (the fault line: fault when kept d20 + Serve is at or under it) | `fault`, `in` |
| `receive` | receiver | Pass check vs the serve roll | `passGrade` (4..-1), `passSymbol`, `passName`, `far` | `perfect`, `good`, `medium`, `poor`, `overpass`, `overpass_tight`, `shank`, `ace` |
| `set` | setter (or emergency setter) | Set check vs `Set DC` (null for a dump) | `emergency`, `passGrade`, `passSymbol`, `effectiveGrade`, `athleticUpgrade`, `liveOptions: [{ player, route, tempo, backRow }]`, `threats`, `chosen`, `setQuality` | `perfect`, `ok`, `poor`, `ball_handling_error`, `dump` |
| `block_read` | defending team; reading middle | Read check (IQ/Speed) vs Disguise check (Set/IQ) | `tempo`, `scheme`, `deception: { threats, routes, optionBonus, variety, settingForm, combo, tempoBonus, total }`, `thresholds`, `blockers` (ids), `blockerCount`, `late`, `wellFormed`, `doubleJump`, `guess`, `middleHeld` | `N_blockers` |
| `attack` | attacker | Spike check (Set for a dump), `vs: null` | `route`, `tempo`, `shot` (`power`, `angle`, `tool`, `tip`, `dump`), `setQuality`, `passSymbol`, `blockers`, `blockersFaced`, `errorAt` (the hitting-error line, same test on Spike) | `in`, `error` |
| `block` | defending team; lead blocker | Block check vs the attack roll | `blockers` | `stuff`, `soft_touch`, `deflection`, `tool`, `clean` |
| `cover` | attacking team; coverer | Dig check vs `Cover DC` | `passGrade`, `passSymbol` when covered | `covered`, `not_covered` |
| `dig` | defending team; digger | Dig check vs heat (the attack roll + heat mods) | `passGrade`, `passSymbol`, `passName`, `far` | `kill`, `overdig`, `perfect`, `good`, `medium`, `poor` |
| `freeball` | team sending it | none | | `freeball` |

Pre-rally events (`rotation`, `substitution`, `timeout`, `libero_swap`) are the first events of the rally they precede.
Match-start events (`momentum`, `antagonize`) open the first rally of set 1; `plans` events open the first rally of the set they apply to (only when a plan changed). Each set in the output carries `plans` (both teams' four plans in that set). `block_read` also carries `standingBlock`.
Routes: `high-outside`, `high-right`, `go`, `fast-right`, `cut-in`, `A`, `B`, `C`, `slide`, `minus`, `pipe`, `bic`, `D`,
`dump`, `overpass`. Tempo: 0 = minus tempo, 1 = 1st tempo, 2 = 2nd tempo, 3 = high ball.

### Quality scale (receptions and digs)

| grade | symbol | name | what the offence can run |
| --- | --- | --- | --- |
| 4 | `#` | perfect | everything |
| 3 | `+` | good | everything; 1st-tempo sets are harder (`set.quickOnGoodPass`), combo bonus halved |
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

`params.mjs` is the single source for every number; this section is the order of play.

1. **Serve.** The server uses the best serve they own (jump serve, else jump float, else standing float). Serve
   total = check on Serve + serve power (+ Power for a jump serve). It is a **fault when kept d20 + Serve is at or
   under the fault line** for that serve type and tier (`serve.float.faultLine`, `faultLineByTier` in the ability
   table). The serve plan picks the target and the risk: `target` aims at the weakest passer, `power` serves harder
   with a higher fault line, `short` drops it in front of the passers.
2. **Receive.** Pass check against the serve total; the margin picks ace, shank, overpass, poor, medium, good or
   perfect (`receive`). The receive plan shifts the check by `plans.receive` when it meets or misses the serve plan;
   `shield` takes the weakest passer out and the other two pass at a small penalty.
3. **Set selection.** The pass grade decides which routes are live (see the quality scale). The setter picks one by
   weighted choice (`setAI`, pulled toward the offence plan by `plans.offenceBias`) and rolls Set against a
   difficulty built from `set.baseDC`, the pass grade and the route. The margin gives a poor, good or perfect set; a
   kept die at or under `set.errorFace` is a handling error.
4. **Block read.** The defending middle rolls Read (IQ and Speed average) against the setter's Disguise (Set and IQ
   average) plus `deception` modifiers for the number of threats, route variety, tempo and set quality. The margin
   against `read.bands` for that tempo gives 0 to 3 blockers, and whether the last one is late or the block well
   formed. The block plan adds or subtracts `plans.block` on attacks of the offence's planned type; a tall middle
   reads quicks better (`height.readPer10cm`).
5. **Attack against the block.** Spike check with set quality, reach (scaled by tempo, `height`) and shot
   modifiers. It is a **hitting error when kept d20 + Spike is at or under `attack.errorLine`** for the set quality
   (shifted by the shot). Otherwise the lead blocker rolls Block (`block`): stuff, soft touch, deflection, tool or
   clean past. A stuff can be covered (Dig against `cover.dc` plus how hard it was stuffed).
6. **Dig.** The attack total plus heat modifiers (open net, tempo, Power, block touch) against a Dig check
   (`dig.bands`): kill, overdig, or a dug ball graded poor to perfect, which becomes the pass for the next attack.
   A counter-attack off a dig or a block cover is swung from a scramble (`transition`): it carries less pace
   (`transition.heat`) and is a more controlled swing (`transition.errorLine` lowers the hitting-error line).
7. **Computer-run plans.** A team with `ai: true` re-picks each plan at the start of every set when
   `plans.ai.vary` is on: its house plan (the `tactics` given) with weight `houseWeight`, each alternative
   with `altWeight`. After losing a set, each plan is instead, with chance `reactChance`, the counter to the
   plan the opponent ran in that set (block plan against their offence, receive formation against their
   serve, offence against their block, serve against their formation). Teams without the flag keep their plans,
   and only flagged teams touch the RNG, so unflagged matches are unchanged.
8. **Fatigue and clutch.** Load builds per action against a Stamina cap and costs `fatigue.penStep` per step; late
   in close sets and in long rallies the clutch abilities apply.
9. **Choice abilities.** At match start each Momentum Player owner rolls 1d4 (3-4: both stats +0.5, 1: -0.75)
   and Antagonize picks its target. Antagonize: the target takes the penalty on the chosen stat only on touches
   against the antagonizer (receiving his serve, digging or blocking his attack, hitting into his block).
   Teammate Chemistry: bonus on a set off the partner's pass or dig and an attack off the partner's set. Standing
   Block (needs Double Jump III): on a double jump, or on a quick where he would be the late last blocker, he is
   not late but blocks at standing reach, with `standingClose` on his block check. Flexibility spin: penalty on the pass of his serve and the dig of his
   attack; midair rotation: bonus on his attack against 2+ blockers. Aura: opponents take the penalty receiving
   his serve and on the block read while he is front row (I), hitting into his block when he is the only
   blocker (II), blocking and digging his attack (III), hitting into any block he is in (IV).

Match structure (rotation, libero swaps, substitutions, timeouts, deciding set) and the full first-tuning
write-up with every band spelled out are in `legacy-2d12scale/README-first-tuning.md`; the structure is unchanged,
the numbers there are in that engine's units.

## Definitions used in the metrics

- Sideout % = receiving-team points / serves received. Points on own serve % = 100 - sideout %.
- First-ball sideout % = first-attack kills by the receiving team / serves in play (serve errors excluded).
- Kill/error/blocked/continue % are per attack attempt (dumps and overpass kills included); blocked = stuffed and not covered.
- Net crossings count the serve, every attack attempt, free balls, overpasses, overdigs and covered blocks.
- Contacts count serve, pass, set, attack, block touch, dig, cover and the first touch on a free ball.
- Middle held/delayed = on sets away from a live middle quick, the opposing middle is absent from the block or is its late last arrival.
