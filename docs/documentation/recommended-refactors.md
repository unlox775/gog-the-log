# Recommended Refactors (to realize v3 planned flows + visibility)

This document lists concrete refactors to implement the architecture and observability goals defined in:

- `docs/documentation/flows-and-parts.md`
- `docs/documentation/ai-to-human-visibility.md`
- source plan: `planning/04_v3.0_modular_architecture.md`

---

## Refactor group A: Enforce the planned module boundaries

### A1. Move orchestration into Yawgmoth as the single runtime coordinator
- Implement/complete:
  - `modules/yawgmoth/event-bus.js`
  - `modules/yawgmoth/game-loop.js`
  - `modules/yawgmoth/state-manager.js`
  - `modules/yawgmoth/input-handler.js`
  - `modules/yawgmoth/collision-manager.js`
  - `modules/yawgmoth/audio-manager.js`
  - `modules/yawgmoth/telemetry.js`
- Ensure module update order is deterministic and documented.
- Prohibit hidden state transitions outside Yawgmoth.

### A2. Keep domain ownership strict
- Character Trafficker owns player mutation.
- Enemy Controller owns enemy mutation/spawn/drop mutation.
- Readme Guy owns screen lifecycle mutation.
- Leonardo Da Vinci owns render output only (no domain mutation).
- Bookwormy Guy owns config/data definitions.

### A3. Eliminate direct cross-domain calls
- Replace direct module-to-module method calls with event bus messages routed by Yawgmoth.
- Add lint/test guardrails for forbidden imports (e.g., Enemy Controller importing Character Trafficker internals).

---

## Refactor group B: Finalize interface contracts and event taxonomy

### B1. Freeze module public APIs
- For each module, create a contract file or README snippet with:
  - method names
  - input/output payload shape
  - emitted/consumed events
- Keep these aligned with `planning/04_v3.0_modular_architecture.md`.

### B2. Standardize event naming and payload envelopes
- Use a unified schema:
  - `eventName`
  - `sourceModule`
  - `targetModule(s)` (optional)
  - `sessionId`, `runId`
  - `timestamp`, `frameNumber`
  - `data`
- Document canonical event names (e.g., `game:start`, `player:damaged`, `enemy:spawned`, `render:request`, `level:complete`).

### B3. Add runtime validators for event payloads
- In debug/developer mode, validate required payload fields per event.
- Emit telemetry errors for malformed events.

---

## Refactor group C: Complete telemetry as a first-class subsystem

### C1. Implement persistent telemetry storage
- Add/complete:
  - `modules/telemetry-system/storage.js` using IndexedDB.
- Persist:
  - sessions
  - runs
  - log entries
  - metrics snapshots

### C2. Add module-level instrumentation controls
- Implement:
  - global on/off
  - per-module toggles
  - per-channel toggles
  - log level controls
- Route all toggles through Telemetry System config APIs.

### C3. Expand telemetry channels to match architecture plan
- Event logging
- Method call logging
- Data query logging (Bookwormy Guy)
- State change logging
- Performance logging (frame timing, call duration)
- Error logging

### C4. Implement interaction graph generation
- Build module-to-module edge counts over selected session/run.
- Surface graph data in telemetry viewer.

---

## Refactor group D: Build the AI-to-human visibility UI surface

### D1. Add module/timeline filter controls to viewer
- Module checkboxes
- Type checkboxes
- Time-range filter
- Search box
- Session + run selectors

### D2. Add object inspector panels
- Player object panel (Character Trafficker snapshot)
- Enemy list panel (Enemy Controller snapshots)
- Config slice panel (Bookwormy Guy selected records)
- Run/session metadata panel (Yawgmoth + telemetry)

Each panel should support:
- compact summary view
- expanded details
- raw JSON view + copy action

### D3. Add compact + full export paths
- Compact export for AI chats (summarized/truncated payloads)
- Full export for deep debugging (complete selected logs + metadata)

---

## Refactor group E: Strengthen flow safety with automated tests

### E1. Critical-path integration tests
- Start flow: startup screen -> `game:start` -> playing state
- Combat loop: spawn/update/render/collision cycle
- Progression: level complete -> transition

### E2. Secondary-path integration tests
- Pause/resume path integrity
- Death/game-over/restart path integrity
- Telemetry viewer export and filter behavior

### E3. Contract tests per module
- Validate module API behavior with mocked dependencies
- Validate emitted events and payload shapes
- Validate no forbidden direct module coupling

---

## Refactor group F: Performance and safety hardening

### F1. Observability overhead limits
- Sample high-frequency logs.
- Cap viewer list rendering.
- Batch writes to IndexedDB.

### F2. Data shaping and redaction
- Truncate oversized payload fields.
- Redact sensitive keys by configurable pattern.
- Mark truncated records explicitly.

### F3. Failure resilience
- Telemetry subsystem failures must never crash gameplay loop.
- Viewer/UI failures should degrade gracefully.

---

## Recommended execution sequence

1. **A + B**: solidify module boundaries and contracts first.
2. **C1 + C2**: make telemetry persistent and controllable.
3. **C3 + C4 + D1**: add full signal channels and useful filtering.
4. **D2 + D3**: add object visibility and export ergonomics.
5. **E**: lock behavior with contract + integration tests.
6. **F**: optimize and harden for production and mobile usage.

This sequence keeps architectural correctness first, then builds visibility depth, then validates and hardens.

