# backend.enemy-controller Factory Tour

## Mechanism story

Welcome to the enemy floor, where motion, pressure, and chaos are manufactured at controlled rates. If the `ui.character-trafficker` module is the pilot's cockpit, `backend.enemy-controller` is the air traffic command center for every hostile object that appears in the arena. It is not just an enemy list. It is a coordinated lifecycle engine that decides when enemies arrive, how they move, when they attack, how they die, and what they leave behind.

Picture a large tactical operations room. Along one wall is the **spawn scheduler**: a programmable timing belt that receives level configuration from `backend.bookwormy-guy` and emits enemy spawn work orders. Along another wall is the **behavior lane**: each enemy type enters its own movement/attack conveyor with pattern logic attached. In the center is the **damage and death desk**: incoming hits are processed, health changes are recorded, and death outcomes (score, drop, split, despawn) are routed to the next modules. Above all of this is a digital event board that reports every major change back to `backend.yawgmoth`.

Operationally, the module can be understood as four loops running continuously:

1. **Spawn loop**  
   - Reads active level/stage context and spawn-rate policy.
   - Advances spawn timers each update tick.
   - Chooses enemy type based on weighted distributions.
   - Emits creation events with IDs and initial state.

2. **Behavior loop**  
   - Updates each enemy position from pattern definitions (straight, zigzag, spiral, tracker, turret-like, etc.).
   - Applies enemy-specific speed, aggression, cooldown, and phase behavior.
   - Determines attack timing and projectile pattern requests.

3. **Health loop**  
   - Accepts damage from collision outcomes and special effects.
   - Mutates enemy health.
   - Emits state-change signals (damaged, low-health, dead).

4. **Outcome loop**  
   - On death: computes score contribution, drop chance, split behavior, and cleanup.
   - On despawn/off-screen: removes inactive instances and emits reason-coded removal events.
   - Keeps active enemy count within performance-safe bounds.

The non-obvious but crucial point is that this module is not a rendering surface and not a collision detector. It is a behavior authority. It should be UI-agnostic and testable headlessly. Rendering and visual flair belong elsewhere. Collision orchestration belongs in `backend.yawgmoth`. Data truth belongs in `backend.bookwormy-guy`. `backend.enemy-controller` owns hostile actor lifecycle and policy enforcement.

From a flow perspective, this module is encountered almost immediately after game start. The critical path becomes lifeless if it fails: no enemies means no combat, no score pressure, no meaningful progression, and no purpose to weapon upgrades. Conversely, if it overfires (too many spawns, broken patterns, invalid positions), gameplay becomes incoherent or unplayable. That is why this module needs richer observability than most: it is the primary pressure generator.

In healthy operation, a single frame update reads like this:

- Spawn timer advances by delta time.
- Zero or more spawn decisions are made.
- New enemies are initialized from normalized config.
- Existing enemies run one movement step.
- Eligible enemies run one attack check.
- Damage inputs from previous frame events are applied.
- Dead or invalid enemies are removed and summarized.

The tour guide's summary: this floor is where the game decides how hard the world pushes back. It must be deterministic enough to debug, dynamic enough to stay engaging, and instrumented enough that humans can see whether pressure is rising for the right reasons.

## Why this is tricky

`backend.enemy-controller` is tricky because it sits at the intersection of pace, fairness, and performance. Small mistakes produce either silent boredom or instant frustration.

The first challenge is **temporal coordination**. Spawn and attack behavior are functions of time, not static state. A tiny timer drift bug can compound into bursty spawn storms. If update intervals are variable, naive timer handling can create uneven enemy cadence, where long frames produce clustered spawns and short frames produce lulls. The module must treat delta time carefully and enforce upper bounds to avoid runaway behavior.

The second challenge is **pattern correctness under constraints**. Enemy behavior often mixes vertical flow with horizontal modulation, target tracking, pattern phases, and conditional attacks. These behaviors are easy to write in isolation but hard to keep stable when combined with boundaries, despawn rules, and collision-driven interruptions. A tracking enemy can jitter if target vectors are updated too aggressively. A spiral enemy can drift off expected paths if angle and radius are not normalized. A turret-like enemy may self-conflict with movement if its assumptions about world scroll are violated.

The third challenge is **configuration drift**. This module depends heavily on external balance data. If config contracts are loose, a missing field can silently fallback to odd defaults and distort gameplay without obvious stack traces. For example, a bad fire-rate value might produce no shots or shot floods. A missing health value might make a tier collapse in difficulty. The module needs guardrails around config ingestion and explicit warning signals when assumptions are violated.

The fourth challenge is **death-path branching**. Enemy death is not one outcome. It can trigger score updates, power-up drops, split-spawn, explosion effects, mission counters, or scripted state transitions. If these branches are implemented as ad hoc side effects, you get ghost bugs: duplicate rewards, missing drops, double removal, or stale references remaining in active lists. The module needs a disciplined "one death event, one removal path" approach.

The fifth challenge is **performance scaling under projectile density**. Enemy behavior and attack generation can become O(n) or worse quickly when enemy counts and shot counts rise together. The module should not do expensive per-enemy operations that can be precomputed or sampled. It should expose summarized metrics and defer expensive cross-entity computations to orchestrators or specialized systems.

The sixth challenge is **debuggability without flood**. Enemy updates can happen every frame for many entities, so raw logging can become unreadable. You need selective instrumentation: sampled movement logs, aggregated spawn summaries, and event-per-meaningful-transition signals. Humans should be able to answer: "Are enemies spawning at the right rate?" without scrolling through thousands of position updates.

In short, this module is tricky because it is both high-frequency and high-impact. It creates the moving parts that define challenge. If it is under-instrumented, failures are mysterious. If over-instrumented naively, signal disappears in noise. The standard demands the middle path: mechanistic clarity with operational visibility.

## Signals to watch

Use these signals as the control panel for this module:

1. `enemy_controller.spawn_tick` (metric)  
   - Contains: elapsed window, spawnTimer, spawnRate, activeEnemyCount.  
   - Use: verify pacing loop is moving predictably.

2. `enemy_controller.enemy_spawned` (event)  
   - Contains: enemyId, type, spawnX, spawnY, levelContext.  
   - Use: verify weighted distribution and placement.

3. `enemy_controller.spawn_blocked` (warn event)  
   - Contains: reason (`cap_reached`, `invalid_config`, `paused`).  
   - Use: detect why expected enemies did not appear.

4. `enemy_controller.behavior_step_sampled` (debug metric, sampled)  
   - Contains: enemyId, type, x, y, velocity, patternState.  
   - Use: inspect movement logic without frame-flood.

5. `enemy_controller.enemy_attack` (event)  
   - Contains: enemyId, type, pattern, projectileCount.  
   - Use: validate fire cadence and projectile factories.

6. `enemy_controller.enemy_damaged` (state/event)  
   - Contains: enemyId, damage, oldHealth, newHealth, source.  
   - Use: ensure damage path is deterministic.

7. `enemy_controller.enemy_destroyed` (info event)  
   - Contains: enemyId, type, reason, scoreValue, dropDecision, splitDecision.  
   - Use: validate death branching and reward correctness.

8. `enemy_controller.enemy_removed` (event)  
   - Contains: enemyId, reason (`destroyed`, `offscreen`, `cleanup`).  
   - Use: ensure lifecycle completion and no leaks.

9. `enemy_controller.active_count_snapshot` (metric)  
   - Contains: count by type + total.  
   - Use: detect overload or starvation.

10. `enemy_controller.config_contract_warning` (warn/error)  
    - Contains: missing/invalid config field details.  
    - Use: catch data integrity issues early.

Interpretation guidance:

- Healthy system shows regular spawn ticks, stable active counts within cap, and consistent attack cadence scaling with progression.
- Unhealthy system shows long stretches without `enemy_spawned`, repeated `spawn_blocked`, or spike patterns where many enemies appear in one burst unexpectedly.
- If `enemy_destroyed` fires without matching `enemy_removed`, lifecycle leak is likely.
- If damage events occur but health never changes, contract or mutation issue exists.

## Healthy sequence example

Scenario: Player starts level 2-2 and survives 20 seconds. Expected behavior:

1. `game:start` emitted by orchestrator.
2. `enemy_controller.spawn_tick` begins with clean timers.
3. `enemy_controller.enemy_spawned` appears every configured interval window, with type mix approximating weights.
4. `enemy_controller.behavior_step_sampled` shows distinct patterns:
   - zigzag enemies oscillate laterally while advancing.
   - fast enemies hold higher vertical velocity.
   - sidewinder enemies show wider horizontal amplitude.
5. `enemy_controller.enemy_attack` appears only after fire eligibility conditions are satisfied.
6. Player projectiles land:
   - `enemy_controller.enemy_damaged` entries show monotonic health reduction.
7. Several enemies die:
   - `enemy_controller.enemy_destroyed` includes score and drop decisions.
   - each death is followed by `enemy_controller.enemy_removed`.
8. `enemy_controller.active_count_snapshot` stays inside expected operating range.
9. No repeated warnings or config contract errors.

Condensed timeline example:

- t+1.8s: spawn tick -> enemy_spawned(type=zigzag)  
- t+3.6s: spawn tick -> enemy_spawned(type=fast)  
- t+5.1s: behavior sample -> zigzag x oscillation normal  
- t+5.6s: enemy_attack(enemyId=E17, projectileCount=1)  
- t+6.0s: enemy_damaged(E17: 25 -> 10)  
- t+6.2s: enemy_destroyed(E17, drop=false, split=false)  
- t+6.2s: enemy_removed(E17, reason=destroyed)  
- t+10.0s: active_count_snapshot(total=7, within cap)  
- t+20.0s: no warnings, cadence stable

This sequence tells you the module is doing its job: pacing is coherent, pattern logic is alive, and lifecycle closure is complete.

## Failure cues and likely causes

### Cue 1: Combat feels empty, few or no enemies

What logs show:
- `spawn_tick` runs, but no `enemy_spawned`.
- Frequent `spawn_blocked` with `reason=invalid_config` or `reason=paused`.

Likely causes:
- Level config missing/invalid spawn rate.
- Module pause flag stuck after state transition.
- Enemy cap incorrectly set to zero due to config read failure.

Next inspections:
- Check `backend.bookwormy-guy` level payload.
- Verify pause/resume events around state transitions.
- Validate cap constant and initialization order.

### Cue 2: Sudden burst spawns and frame drops

What logs show:
- Long delay then many `enemy_spawned` events in one frame window.
- Active count spikes above expected range.
- Frame metrics degrade immediately after spawn burst.

Likely causes:
- Timer accumulation bug after lag frame.
- Spawn loop not consuming elapsed time safely.
- Missing per-tick spawn cap.

Next inspections:
- Inspect spawn timer update logic and clamping.
- Add spawn burst guard metric.
- Verify delta time bounding in orchestrator.

### Cue 3: Enemies move oddly (jitter, drift, teleport)

What logs show:
- `behavior_step_sampled` has discontinuous position jumps.
- Pattern states reset unexpectedly.

Likely causes:
- Pattern state mutation shared between instances.
- Incorrect normalization in direction vectors.
- Conflicting world-scroll adjustment applied twice.

Next inspections:
- Validate per-enemy isolated state.
- Verify one coordinate authority per update step.
- Check pattern-specific math under boundary conditions.

### Cue 4: Enemies attack too often or never attack

What logs show:
- `enemy_attack` absent for classes that should fire, or floods from many entities every tick.

Likely causes:
- Attack cooldown units mismatch (ms vs seconds).
- Fire-rate config parse issue.
- Eligibility gate (distance/visibility/state) broken.

Next inspections:
- Confirm cooldown comparison and units.
- Verify config schema validation warnings.
- Instrument cooldown remaining values sampled.

### Cue 5: Kills happen but rewards/drops are wrong

What logs show:
- `enemy_destroyed` without expected score updates.
- Drop decisions inconsistent with configured probabilities.
- Split behavior triggers when disabled.

Likely causes:
- Death branching performed in multiple places with race conditions.
- Score update handled outside canonical destroy path.
- Random sampling called multiple times for same death.

Next inspections:
- Enforce one death handler and reason-coded branch.
- Correlate enemyId across damage->destroy->remove sequence.
- Verify reward writes occur exactly once.

### Cue 6: Memory/performance degradation over long run

What logs show:
- `active_count_snapshot` slowly climbs even when kill rate is high.
- Missing `enemy_removed` for some IDs.

Likely causes:
- Lifecycle leak (entity not removed after death/offscreen).
- References retained in side collections.

Next inspections:
- Add leak detector comparing created/destroyed/removed counts.
- Audit all removal paths for reason completeness.

Final operator advice: when this module misbehaves, start with pacing signals (spawn), then lifecycle closure (destroy/remove), then pattern details. Fixing those in order resolves most incidents quickly and keeps you from chasing render symptoms that are actually behavior-rooted.

