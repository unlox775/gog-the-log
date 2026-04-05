# AI-to-Human Visibility for Tyrian Reborn

## Purpose

This document defines how humans and AI agents should observe, diagnose, and explain behavior in this application without changing gameplay behavior for normal users. It is the "factory floor tour" for runtime state, object flow, and performance signals.

## Scope

- Runtime target: browser game served from `docs/index.html` and `docs/game.js`.
- Existing observability assets: `telemetry-system.js`, `telemetry-wrapper.js`, `debug-panel.js`.
- Planned coverage: all major frontend components and backend modules listed in `flows-and-parts.md`.

## Visibility Principles

1. Instrumentation is opt-in and granular.
2. Default gameplay behavior stays visually unchanged when instrumentation is off.
3. Logs are structured, compact, and copyable for AI debugging workflows.
4. Module-level toggles must let users isolate noise-heavy sources.
5. Session history must survive page reloads.
6. Every critical path step should have at least one start and one completion signal.

## Operating Modes

### Mode A: Normal Runtime
- Developer mode off.
- Minimal telemetry only (fatal errors and coarse lifecycle markers).
- No debug panel controls visible.

### Mode B: Developer Runtime
- Developer mode on.
- Bug icon visible and panel enabled.
- Module-level toggles decide what is recorded and shown.
- Optional performance timing and payload summaries enabled per module.

## Control Surface Specification

Developer mode panel should include:

1. Global developer mode toggle.
2. Per-module instrumentation toggles.
3. Log level selector (`error`, `warn`, `info`, `debug`).
4. Session selector (current and previous runs).
5. Filter chips to hide/show specific modules in view without deleting data.
6. Copy compact log bundle action.
7. Export full session JSON action.
8. Object browser launcher.

## Logging Contract

## Log Entry Shape

Each entry should include:

- `id`: unique entry id.
- `sessionId`: gameplay session id.
- `timestampMs`: relative session timestamp.
- `type`: event, call, state, metric, error.
- `module`: source module.
- `action`: semantic action name.
- `summary`: compact, human-readable summary.
- `payload`: trimmed structured data.
- `objectRefs`: optional ids such as `enemyId`, `bulletId`, `powerUpId`.
- `durationMs`: optional elapsed time for timed operations.
- `severity`: debug/info/warn/error.

## Payload Size Rules

- Default payload limit: 1.5 KB per entry after serialization.
- Large collections use summaries (`count`, `sample`, `keys`) not full dumps.
- Full raw object access is available through object browser, not inline logs.

## Session Persistence Contract

- Start a new session record each time app is loaded.
- Persist session metadata and entries in IndexedDB.
- Keep the latest 20 sessions by default.
- Allow user to purge all sessions.
- Preserve one-click copy and export from any historical session.

## Frontend Instrumentation Plan

The table below describes what to log and expected frequency in a typical 60-second gameplay session.

| Frontend Component | Events to Log | Typical Frequency |
| --- | --- | --- |
| Start Screen | rendered, start_clicked, start_via_space | 1-3 total |
| HUD | hud_updated (score/level/health/weapon deltas only) | 20-120 |
| Canvas Gameplay Surface | frame_rendered_metric (sampled), render_phase_timing | 6-60 (sampled, not per frame) |
| Pause Screen | pause_opened, pause_closed | 0-6 |
| Game Over Screen | game_over_rendered, restart_clicked | 0-2 |
| Mute Button | audio_toggled | 0-4 |
| Debug Panel | panel_opened, filter_changed, export_clicked, copy_clicked | 0-20 |

Notes:
- Frame-level events should be sampled (for example, one metric every 10 frames) to avoid log floods.
- HUD logs should emit only on value change, not on every render.

## Backend Instrumentation Plan

| Backend Module | Events to Log | Typical Frequency |
| --- | --- | --- |
| Game Orchestrator | game_initialized, state_changed, enemy_spawned, collision_batch_resolved, level_up, game_over | 30-300 |
| Player | movement_tick_sampled, weapon_switched, weapon_stats_loaded, shot_fired, special_used, damaged, healed, upgrade_applied | 40-500 |
| Enemy | enemy_created, enemy_pattern_step_sampled, enemy_shot, enemy_damaged, enemy_destroyed | 50-1000 |
| Bullet | bullet_created, homing_target_acquired, bullet_expired, bullet_hit | 80-2000 |
| PowerUp | powerup_spawned, powerup_collected, powerup_applied | 0-40 |
| Particle | particle_batch_created, particle_pool_trimmed | 5-120 |
| Bookwormy Guy | getWeapon, getEnemyType, getGameConfig, getStageConfig query summaries | 10-200 |
| Telemetry System | telemetry_enabled_changed, entry_dropped_for_size, export_generated, session_saved | 1-30 |

Notes:
- Bullet and enemy internals can be very noisy; default to sampled debug level.
- Collision logging should be aggregated per tick (`checked`, `hits`, `removed`) rather than one log per pair.

## Critical Path Visibility Map

1. App load: `game_initialized`, `datastore_ready`, `start_screen_rendered`.
2. Start action: `start_clicked` or `start_via_space`, then `state_changed:start->playing`.
3. First combat loop: sampled `player_update`, `enemy_spawned`, `shot_fired`.
4. Collision and scoring: `collision_batch_resolved`, `enemy_destroyed`, `score_changed`.
5. Progression: `level_up` and spawn-rate adjustment metric.
6. Failure: `player_health_zero`, `state_changed:playing->gameOver`, `game_over_rendered`.

If these markers are present and ordered correctly, the primary value path is functioning.

## Object Visibility Strategy

Humans need direct object-level visibility in addition to logs. Provide an object browser in debug mode with mobile-safe navigation.

## Object Categories to Expose

1. Player snapshot:
   - Position, health, maxHealth, upgrades, weapon slot, mapped weapon id, cooldowns.
2. Active enemies:
   - Enemy id, type, health, position, speed, movement state, lastShot.
3. Active bullets:
   - Bullet id, owner, type, damage, speed, target reference, life.
4. Active power-ups:
   - Type, tier, position, spawnedAt.
5. Runtime config snapshot:
   - Current level, spawn rate, active stage config, key constants.
6. Datastore records:
   - Weapon config and enemy config lookups used during session.

## UI Pattern for Object Browser

- Default view: compact cards with key fields.
- Per-card actions:
  - "Inspect" for expanded key/value rendering.
  - "Raw JSON" for complete object dump.
- Large lists:
  - paginated or virtualized.
  - quick filters by type/id/state.

## Log Viewer Experience Requirements

1. Timeline-ordered entries with clear module labels.
2. Hide/show toggles by module.
3. Filter by severity and entry type.
4. Search across `action`, `summary`, and object references.
5. Session switcher with timestamps and durations.
6. Copy bundle options:
   - compact text summary for chat.
   - full JSON for deep analysis.

## Copy-Friendly Output Format

The compact copy format should include:

- Session metadata (`sessionId`, startedAt, duration, build marker).
- Enabled modules and log level.
- Error and warning summary.
- Top N recent entries (default 200) with trimmed payload.
- Performance summary (`avgFrameMs`, `maxFrameMs`, spawn/collision rates).

This keeps chat payloads manageable while preserving diagnostic value.

## AI Retrieval Strategy

Primary approach:
- Human copies compact or full logs into AI chat context.

Secondary approach:
- Optional authenticated log endpoint for AI retrieval.
- Must include explicit user opt-in, token scoping, and session-level authorization.
- Not required for first implementation.

## Performance Guardrails

- Instrumentation overhead target: under 5% FPS impact in developer mode.
- Log write path must be non-blocking and batched.
- Sampling defaults:
  - frame metrics sampled.
  - repetitive updates aggregated.
- Hard cap on in-memory entries before flush.

## Privacy and Safety Rules

- Do not log raw keyboard input text, only control keys needed for gameplay diagnostics.
- Do not include personal identifiers in telemetry payloads.
- Redact unknown large strings by default if they exceed limits.

## Rollout Checklist

- Define module ids and action taxonomy.
- Add toggle registry for all components/modules.
- Persist sessions to IndexedDB.
- Implement object browser with raw JSON fallback.
- Add copy compact bundle action.
- Add viewer filters and session switcher.
- Verify primary critical path emits expected markers.

## Current-State Summary

Already implemented:
- Telemetry logging primitives.
- Proxy-based Bookwormy call logging.
- In-app debug panel with live logs and screenshot capture.
- JSON export and basic clear behavior.

Missing for full target:
- Module toggle registry tied to logging emitters.
- Persistent cross-reload sessions.
- Object browser for core domain objects.
- Noise controls for high-frequency systems.
- Formal compact copy bundle format.
