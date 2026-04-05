# Recommended Refactors

This document proposes refactors needed to make the goals in `flows-and-parts.md` and `ai-to-human-visibility.md` fully real in the codebase.

## Refactor intent

- Preserve existing gameplay behavior.
- Improve architecture clarity (front-end surfaces vs domain modules vs cross-cutting harnesses).
- Add disciplined observability with strong on/off controls and shareable diagnostics.

---

## Priority 1: Establish explicit module boundaries without changing behavior

### Why

Current runtime logic is centralized in `docs/game.js` with multiple domain responsibilities in one file. That works functionally but makes API contracts and observability ownership harder to enforce.

### Refactor

1. Extract runtime classes from `docs/game.js` into modules while preserving contracts:
   - `modules/runtime/game-orchestrator.js` (currently `Game`)
   - `modules/domain/player.js`
   - `modules/domain/enemy.js`
   - `modules/domain/bullet.js`
   - `modules/domain/power-up.js`
   - `modules/domain/particle.js`
2. Keep `docs/game.js` as thin bootstrap/composition entry.
3. Introduce an explicit dependency container object passed at construction time:
   - `{ dataStore, telemetry, featureFlags, clock }`

### Outcome

- Clear ownership of contracts per module.
- Easier to instrument modules independently.
- Reduced coupling between rendering/input/game-state concerns.

---

## Priority 2: Introduce a formal feature flag system for visibility

### Why

Visibility needs explicit per-module control to avoid noise and performance drift.

### Refactor

1. Add `modules/observability/feature-flags.js` with defaults:
   - `developerMode`
   - `instrumentationEnabled`
   - per-module gates (`log.Game`, `log.Player`, etc.)
   - verbosity (`minimal|standard|detailed`)
2. Add a lightweight getter API:
   - `isEnabled(flagName)`
   - `setFlag(flagName, value)`
   - `getSnapshot()`
3. Wire `TelemetrySystem` and `DebugPanel` to this API.

### Outcome

- Unified switchboard for AI/human debugging.
- Controlled overhead and predictable logging behavior.

---

## Priority 3: Session/run-aware telemetry persistence

### Why

Current logs are memory-only and reset on reload; this blocks longitudinal debugging and cross-run comparison.

### Refactor

1. Extend `TelemetrySystem` log schema:
   - `sessionId`, `runId`, `eventId`, `severity`, optional `durationMs`.
2. Add `modules/observability/telemetry-storage-indexeddb.js`.
3. Persist:
   - Session metadata
   - Run metadata
   - Log entries (chunked/batched)
4. Add retention policy:
   - max sessions kept
   - max entries per session

### Outcome

- Historical log access after reload.
- Better AI handoff with exact session/run context.

---

## Priority 4: Object inspector for important runtime/domain objects

### Why

Debugging needs direct visibility into key objects ("what is flowing in the pipes"), not only event lines.

### Refactor

1. Add `modules/observability/object-inspector.js` with providers:
   - `getPlayerSnapshot()`
   - `getEnemySnapshots(limit/filter)`
   - `getPowerUpSnapshots()`
   - `getBookwormyConfigSlice(type, key)`
2. Add inspector tab to `DebugPanel`:
   - compact list cards
   - expandable details
   - raw JSON + copy action
3. Add payload normalizer:
   - max depth
   - max string length
   - redaction hook for sensitive keys

### Outcome

- Fast human understanding of runtime state.
- Better evidence for AI debugging and root-cause analysis.

---

## Priority 5: Improve log viewer filtering and usability

### Why

Current panel streams logs but lacks first-class module/type/run filtering controls.

### Refactor

1. Add filter state in debug panel:
   - module toggles
   - type toggles (`call`, `event`, `error`)
   - run selector
   - text search
2. Use `TelemetrySystem.getFilteredLogs(...)` with extended filter shape.
3. Add compact copy/export modes:
   - compact text for chat contexts
   - full JSON for archive

### Outcome

- Less noise during active debugging.
- Faster narrowing to relevant interactions.

---

## Priority 6: Add integration tests for declared critical flows

### Why

The critical-path document should be executable as regression protection.

### Refactor

1. Add browser integration tests (Playwright recommended) for:
   - Critical flow: start -> play -> gameOver -> restart
   - Secondary A: weapon switch and stat effect appears
   - Secondary B: open debug panel and export logs
2. Add deterministic test mode hooks:
   - seeded RNG
   - optional fixed enemy spawn script for reproducibility

### Outcome

- Automated proof that primary value path still works after refactors.
- Confidence in telemetry/debug harness behavior.

---

## Priority 7: Separate environmental harnesses from business modules

### Why

Cross-cutting systems should be explicit shared infrastructure, not hidden inside orchestrator code.

### Refactor

1. Move infrastructure concerns into dedicated modules:
   - `modules/platform/input-harness.js`
   - `modules/platform/audio-harness.js`
   - `modules/platform/frame-clock.js`
   - `modules/platform/storage-harness.js`
2. Inject these into `Game`/orchestrator via constructor dependencies.

### Outcome

- Cleaner mental model of what is "plumbing" vs "domain."
- Easier future migration to alternate front-end frameworks.

---

## Priority 8: Runtime architecture alignment with planned modules

### Why

Named modules (`Yawgmoth`, `CharacterTrafficker`, etc.) exist as placeholders; either activate them or retire them to avoid ambiguity.

### Refactor options

1. **Adopt planned naming fully**:
   - Implement the placeholder modules and route runtime through them.
2. **Retire placeholder naming**:
   - Consolidate around current naming and remove unused stubs.

### Outcome

- Eliminates split-brain documentation and reduces onboarding confusion.

---

## Suggested implementation sequence

1. Priority 2 (feature flags)
2. Priority 3 (session/run telemetry persistence)
3. Priority 5 (viewer filtering)
4. Priority 4 (object inspector)
5. Priority 1 + 7 (code boundary extraction and harness separation)
6. Priority 6 (integration tests)
7. Priority 8 (module naming alignment)

This sequence delivers observability value early while minimizing gameplay regression risk.
