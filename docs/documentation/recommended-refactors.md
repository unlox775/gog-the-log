# Recommended Refactors for Flow Discipline and Visibility

## Purpose

This document turns the flow and visibility strategy into concrete refactor work for the current codebase. It focuses on structural changes, observability completeness, and testability without changing product intent.

## Current Architecture Snapshot

- Runtime behavior is concentrated in `docs/game.js`.
- Data retrieval is partially modular through `docs/modules/bookwormy-guy.js`.
- Observability primitives exist in `telemetry-system.js`, `telemetry-wrapper.js`, and `debug-panel.js`.
- Planned v3 modules exist as stubs but do not own runtime behavior yet:
  - `yawgmoth.js`
  - `character-trafficker.js`
  - `enemy-controller.js`
  - `readme-guy.js`
  - `leonardo-da-vinci.js`

## Refactor Goals

1. Establish strong module contracts between UI and backend logic.
2. Move critical path behavior out of monolithic orchestration.
3. Add durable AI-to-human visibility with low-noise controls.
4. Guarantee critical and secondary paths with integration tests.
5. Keep gameplay behavior stable during migration.

## Refactor Workstreams

## 1) Runtime Ownership Refactor

### 1.1 Extract `Game` orchestration into Yawgmoth

- Current issue:
  - `Game` currently handles event setup, update loop, render loop, spawn logic, collisions, and UI mutation directly.
- Refactor:
  - Move orchestration concerns into `Yawgmoth`:
    - game loop timing
    - state transitions
    - input dispatch
    - cross-module coordination
  - Keep `Game` as thin composition root or remove after migration.
- Acceptance criteria:
  - `Yawgmoth.start()` drives update and render.
  - `Yawgmoth` owns state enum and transition logs.
  - Existing gameplay states still work (`start`, `playing`, `paused`, `gameOver`).

### 1.2 Move player logic into Character Trafficker

- Current issue:
  - Player domain and rendering are embedded inside `game.js`.
- Refactor:
  - Relocate player behavior and state mutation into `CharacterTrafficker`.
  - Keep API contract stable:
    - movement update
    - weapon switch
    - firing
    - cooldown handling
    - upgrades and damage/heal.
- Acceptance criteria:
  - Player creation and updates are owned by `CharacterTrafficker`.
  - Weapon switch path still resolves Bookwormy definitions correctly.
  - HUD shows correct weapon, health, and level values.

### 1.3 Move enemy lifecycle into Enemy Controller

- Current issue:
  - Enemy creation, pattern movement, attack, and death outcomes are embedded in shared game loop logic.
- Refactor:
  - Relocate enemy lifecycle behavior into `EnemyController`:
    - timed spawn
    - weighted type selection
    - per-type update and shot patterns
    - death and reward emissions.
- Acceptance criteria:
  - Enemy spawn and movement no longer live in `Game.update`.
  - EnemyController emits events for create, shot, damage, and destroy.
  - Score and drops remain behaviorally equivalent.

### 1.4 Move rendering ownership into Leonardo Da Vinci

- Current issue:
  - Render sequencing and object rendering code are tightly coupled with simulation.
- Refactor:
  - Move draw responsibilities to `LeonardoDaVinci`:
    - background and stars
    - entities
    - particles and effects
    - UI overlays.
- Acceptance criteria:
  - Simulation and rendering loops are separated.
  - Render order remains correct.
  - Visual output remains functionally equivalent.

### 1.5 Move UI/startup controls into Readme Guy

- Current issue:
  - Start/restart/pause and screen toggles are controlled directly in game orchestration.
- Refactor:
  - Move overlay/UI flow ownership to `ReadmeGuy` with explicit contract:
    - start flow
    - game over flow
    - pause flow
    - mute button coordination.
- Acceptance criteria:
  - UI state changes are centralized in ReadmeGuy.
  - Game state transitions still match user expectations.

## 2) Contract and Event Topology Refactor

### 2.1 Introduce explicit event bus interface

- Current issue:
  - Module communication is mostly direct object mutation/calls.
- Refactor:
  - Add central event bus with typed event names and payload schemas.
  - Route module interactions via events rather than deep direct access.
- Acceptance criteria:
  - All cross-module interactions occur via bus or explicit interfaces.
  - Event names are documented in one source file.
  - Telemetry can observe event flow end-to-end.

### 2.2 Define stable module contracts

- Current issue:
  - Stubs exist but no enforced contracts.
- Refactor:
  - Add contract docs and lightweight runtime guards for:
    - Character Trafficker
    - Enemy Controller
    - Leonardo Da Vinci
    - Readme Guy
    - Bookwormy Guy
    - Yawgmoth
- Acceptance criteria:
  - Each module exposes only public API methods.
  - Contracts include input and output expectations.
  - Violations produce structured warning logs.

### 2.3 Standardize domain identifiers

- Current issue:
  - Many objects are anonymous in logs and hard to trace.
- Refactor:
  - Add generated ids to runtime objects:
    - player id
    - enemy ids
    - bullet ids
    - power-up ids
    - session id.
- Acceptance criteria:
  - Telemetry entries include relevant ids.
  - Object browser can locate entities by id.

## 3) Data Discipline Refactor

### 3.1 Enforce read-only Bookwormy data boundaries

- Current issue:
  - Runtime mutation methods exist (`updateLevelConfig`, `updateEnemyType`) without clear policy.
- Refactor:
  - Introduce explicit mode gating:
    - production mode: immutable reads only
    - debug mode: controlled overrides with audit logs.
- Acceptance criteria:
  - No accidental runtime data mutation in normal play.
  - Any override is logged with source and reason.

### 3.2 Cache policy cleanup

- Current issue:
  - Ad hoc cache proxy in `Game` with no invalidation strategy.
- Refactor:
  - Define cache tiers:
    - static configs cached for session
    - dynamic reads bypass cache or include explicit invalidation.
- Acceptance criteria:
  - Cache behavior is deterministic and documented.
  - No stale dynamic data bugs introduced by caching.

## 4) AI-to-Human Visibility Refactor

### 4.1 Add instrumentation toggle registry

- Current issue:
  - Logging exists but not fully controllable at module granularity.
- Refactor:
  - Add toggle registry and runtime controls:
    - global enable
    - per-module enable
    - per-type enable (`event`, `call`, `state`, `metric`, `error`)
    - log level threshold.
- Acceptance criteria:
  - User can enable only chosen modules.
  - Noise-heavy modules can be hidden and disabled independently.

### 4.2 Persist telemetry sessions

- Current issue:
  - Logs are in-memory and lost on reload.
- Refactor:
  - Persist session logs to IndexedDB with session metadata.
  - Keep rolling history and prune old sessions.
- Acceptance criteria:
  - Previous sessions are viewable after reload.
  - Export from historical sessions works.

### 4.3 Build object browser in debug panel

- Current issue:
  - Logs exist, but humans cannot reliably inspect raw runtime objects.
- Refactor:
  - Add object browser tabs:
    - player
    - enemies
    - bullets
    - power-ups
    - config snapshots.
  - Add compact card view and raw JSON view.
- Acceptance criteria:
  - User can inspect live object snapshots.
  - Raw JSON is available per object with safe truncation in UI.

### 4.4 Add compact copy bundle for AI chat

- Current issue:
  - Export is full JSON only; hard to paste into AI context at useful size.
- Refactor:
  - Add "copy compact diagnostics" action including:
    - session metadata
    - enabled modules
    - warnings/errors summary
    - sampled timeline tail
    - performance summary.
- Acceptance criteria:
  - One-click compact copy under practical token size.
  - Includes enough context to reproduce critical flow failures.

### 4.5 Add performance-safe logging mechanics

- Current issue:
  - High-frequency systems can flood logs and impact performance.
- Refactor:
  - Add:
    - sampling
    - aggregation windows
    - payload truncation by schema
    - drop counters for overflow.
- Acceptance criteria:
  - Developer mode overhead target stays below 5 percent.
  - Dropped entries are visible through counters and warnings.

## 5) Critical-Flow Test Harness Refactor

### 5.1 Create master integration test for primary flow

- Flow covered:
  - Load app -> start game -> move/shoot -> destroy enemy -> score update -> player death -> game over.
- Refactor:
  - Add browser-level integration test using Playwright or equivalent.
- Acceptance criteria:
  - Test validates visible state transitions and key telemetry markers.
  - Test runs in CI.

### 5.2 Add secondary flow test for weapon and power-up loop

- Flow covered:
  - Start game -> switch weapons -> collect power-up -> verify stat or weapon effect.
- Refactor:
  - Add deterministic test hooks for spawning a known power-up and enemy pattern.
- Acceptance criteria:
  - Test verifies weapon label updates and expected behavioral change.
  - Test verifies power-up application semantics.

### 5.3 Add tertiary flow test for pause and debug behavior

- Flow covered:
  - Pause with P -> resume -> open debug panel -> export logs.
- Refactor:
  - Validate no control conflicts and no stuck states.
- Acceptance criteria:
  - Pause/resume reliably toggles.
  - Debug panel actions do not break gameplay state machine.

## 6) Migration Sequencing

## Phase A: Safety and contracts first

1. Introduce event contracts and module APIs.
2. Add object ids and telemetry schema.
3. Add integration tests around current behavior before large moves.

## Phase B: Extract behavior by domain

1. Extract player behavior.
2. Extract enemy lifecycle.
3. Extract rendering ownership.
4. Extract UI/startup ownership.
5. Move orchestration core into Yawgmoth.

## Phase C: Complete visibility layer

1. Toggle registry.
2. Session persistence.
3. Object browser.
4. Compact copy bundle.
5. Performance guardrails.

## Phase D: Hardening

1. Run parity tests against baseline behavior.
2. Tune sampled telemetry.
3. Finalize documentation and contract references.

## Definition of Done

This refactor program is complete when all statements below are true:

1. Primary and secondary flows are documented, test-covered, and passing.
2. Runtime ownership is modular with explicit contracts and event topology.
3. Debug panel supports module-level observability and object browsing.
4. Telemetry sessions persist across reloads and are exportable.
5. Compact AI copy bundle is available and useful for diagnostics.
6. Gameplay remains stable and recognizable relative to current behavior.
