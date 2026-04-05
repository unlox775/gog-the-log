# AI-to-Human Visibility Layer

This document defines a practical observability framework for this repository so humans (and AI assistants) can inspect what the app is doing without changing gameplay behavior.

## Scope and intent

- Current runtime target: `docs/index.html` + `docs/game.js` + active modules in `docs/modules/`.
- Objective: create a consistent "factory floor tour" of game behavior by exposing module-level instrumentation, object visibility, and session-scoped logs.
- Constraint: visibility tooling must be optional and gated to avoid unnecessary performance overhead in normal play.

---

## Visibility principles

1. **Module-boundary logging over ad hoc console logs.** Instrument at contracts (`Game`, `Player`, `Enemy`, `BookwormyGuy`, telemetry services) rather than scattered statements.
2. **Opt-in verbosity.** Default telemetry remains lightweight; deeper probes are enabled by feature flags per module/flow.
3. **No required UI mutation for debugging.** Turning on instrumentation should primarily change captured data and debug panel availability, not core game visuals.
4. **Session-first diagnostics.** Logs are grouped by session/run so replay and comparison are straightforward.
5. **Human-shareable output.** Debug data should be easy to export/copy in compact JSON, with redaction and truncation rules.

---

## Visibility control model

## 1) Global gates

- `developerMode` (master switch)
  - Enables debug affordances (bug icon, advanced log controls, object inspectors).
- `instrumentationEnabled` (master logging gate)
  - Enables structured event/call emission.

## 2) Per-module gates

Each major part should have a boolean gate:

- `log.Game`
- `log.Player`
- `log.Enemy`
- `log.Bullet`
- `log.PowerUp`
- `log.BookwormyGuy`
- `log.DebugPanel`
- `log.TelemetrySystem`

Optional per-channel gates:

- `log.calls`
- `log.events`
- `log.errors`
- `log.performance`
- `log.stateTransitions`

## 3) Verbosity levels

- `minimal`: start/end + errors only.
- `standard`: key state transitions + payload summaries.
- `detailed`: includes selected per-entity events and timings.

---

## Session and run model

## Session object (page lifecycle)

Create/track a session metadata envelope:

- `sessionId`
- `startedAt`
- `buildVersion`
- `userAgent`
- `flagsSnapshot` (all visibility gates)

## Run object (per game attempt)

Every START GAME creates a run envelope:

- `runId`
- `sessionId`
- `startedAt`
- `endedAt`
- `endReason` (`gameOver`, `manualRestart`, `navigation`)
- `scoreFinal`

All events include `sessionId` and, when playing, `runId`.

---

## Telemetry tour map (what to log by module)

The tables below define high-value events and expected event volume so noisy points can be controlled.

### Front-end surface: Game shell + lifecycle

#### `Game` (orchestrator in `docs/game.js`)

- **Events**
  - `game_initialized`
  - `game_state_changed` (`start` -> `playing` -> `paused` -> `gameOver`)
  - `run_started`, `run_ended`
  - `ui_updated` (sampled; not every frame)
  - `audio_toggled`
- **Performance metrics**
  - frame time percentile snapshots (sample every N frames)
  - update/render elapsed
- **Typical frequency**
  - state events: low
  - frame metrics: high if unthrottled -> must sample

#### Overlay components (`startScreen`, `pauseScreen`, `gameOverScreen`, HUD)

- **Events**
  - `overlay_shown`, `overlay_hidden`
  - `hud_value_changed` (score/health/weapon/level; emit on value change only)
- **Typical frequency**
  - low/moderate

### Input + interaction

#### Input handling (`Game.setupEventListeners`)

- **Events**
  - `input_keydown` (filtered to control keys)
  - `input_keyup` (filtered, optional)
  - `action_triggered` (`start`, `pause_toggle`, `weapon_switch`, `shoot`, `special`)
- **Typical frequency**
  - potentially high; restrict to mapped controls and edge-triggered events

### Domain module tour

#### `Player`

- **Events**
  - `player_spawned`
  - `player_moved` (sampled or threshold-based, not every frame)
  - `weapon_switch`
  - `weapon_stats_loaded`
  - `player_damaged`, `player_healed`
  - `player_upgrade_applied`
- **Payload guidance**
  - include weapon key/level and summarized stats; avoid full redundant structures

#### `Enemy`

- **Events**
  - `enemy_spawned`
  - `enemy_attack_fired`
  - `enemy_damaged`
  - `enemy_destroyed`
- **Payload guidance**
  - include `enemyId`, `type`, `tier`, `healthBefore/After`, `pointsAwarded`
- **Typical frequency**
  - high in active runs -> consider aggregation summaries every X seconds

#### `Bullet`

- **Events**
  - default: no per-frame logging
  - optional detailed mode: `bullet_spawned`, `bullet_hit`, `bullet_expired`
- **Typical frequency**
  - very high; detailed mode only

#### `PowerUp`

- **Events**
  - `powerup_spawned`, `powerup_collected`, `powerup_applied`
- **Payload guidance**
  - include type, tier, and effect summary

### Data and service modules

#### `BookwormyGuy`

- **Events/calls**
  - method-level call logs via wrapper (already present)
  - optional `cache_hit/cache_miss` for proxied cache layer
- **Payload guidance**
  - method name + lightweight args summary
  - avoid dumping entire static datasets

#### `TelemetrySystem`

- **Events**
  - `telemetry_enabled_changed`
  - `telemetry_exported`
  - `telemetry_cleared`

#### `DebugPanel`

- **Events**
  - `debug_panel_opened/closed`
  - `debug_pause_toggled`
  - `screenshot_captured`
  - `logs_export_requested`

---

## Persisted-object visibility strategy

For this game, "important objects" are runtime entities and selected configuration records.

## Object families to expose

1. **Run state objects**
   - player snapshot
   - active enemies (summary rows)
   - active bullets (summary only by default)
   - active power-ups
2. **Config objects**
   - selected weapon definitions from `BookwormyGuy`
   - selected enemy definitions from `BookwormyGuy`
3. **Diagnostics objects**
   - recent errors
   - event counters by module/type

## Viewer format

- **List view first** (compact cards/rows with key fields)
- **Expandable detail per item** (structured field table)
- **Raw JSON button** per item
  - exact object dump (with redaction/truncation guard)
  - copy-to-clipboard support

## Suggested fields by object type

- Player: health, maxHealth, weapon, weaponLevel, upgrades, cooldowns.
- Enemy: id/type/tier, health, position, aggression, lastShot.
- PowerUp: type, tier, position, age.
- Weapon config: name, fireRate, damage, projectiles, level.

---

## Log viewer requirements

## Core capabilities

- Session selector (current + previous sessions)
- Run selector within session
- Time-ordered event stream
- Filters:
  - by module
  - by event type
  - by severity
  - by runId
- Quick hide/show toggles for noisy modules
- Search by event name or payload key/value

## Export and copy flows

- **Quick copy (compact)** for AI chat pasting:
  - condensed JSON lines
  - payload truncation and count summaries
- **Full export (JSON file)** for deep analysis:
  - includes metadata + all selected events

## Retention

- Keep multiple sessions, not just current memory buffer.
- Proposed storage tiers:
  - in-memory rolling buffer (fast UI)
  - persisted store for prior sessions (`IndexedDB` preferred)

---

## Payload and redaction rules

- Truncate long strings and oversized arrays.
- Replace non-serializable values with markers.
- Add `truncated: true` metadata when reducing payload.
- Provide optional redaction hook for sensitive fields:
  - keys matching `token`, `secret`, `key`, `auth` (configurable).

---

## Performance guardrails

- Never log per-frame entity positions in default mode.
- Sample high-frequency metrics (e.g., every 30-60 frames).
- Cap visible log DOM entries (already done in debug panel; keep).
- Batch UI updates for high-volume event bursts where possible.
- Make screenshot cadence configurable and disable by default in production mode.

---

## AI-assisted debugging workflow

1. Human enables `developerMode` and module flags relevant to the failing flow.
2. Human reproduces the issue in one run.
3. Human opens debug panel and exports compact logs (or full JSON when needed).
4. AI reads logs with known module/flow vocabulary from `flows-and-parts.md`.
5. AI proposes fixes tied to concrete module events and contracts.

Future extension:

- Add secure remote retrieval endpoint/token flow for AI pull-based diagnostics.
- Keep local export path as baseline even when remote flow exists.

---

## Current implementation coverage vs target

Implemented now:

- Telemetry event/call/error logging foundation.
- Proxy-wrapped data store calls.
- Debug panel with live logs, screenshots, export, clear.
- Basic localStorage persistence for panel open/closed state.

Not yet implemented (recommended):

- Per-module/per-event visibility flags.
- Session/run persistence across page reloads.
- Object inspector for runtime entities/config records.
- Filter controls in UI (module/type/run).
- IndexedDB-backed log history.

---

## Acceptance criteria (for future implementation)

- A user can enable/disable instrumentation globally and by module.
- Logs can be filtered interactively without code edits.
- At least the last N sessions are reviewable after reload.
- A user can inspect core runtime objects in summary + raw JSON forms.
- Exported logs are compact enough for AI chat, with optional full-fidelity export.
- Default play mode shows negligible regression in frame pacing.
