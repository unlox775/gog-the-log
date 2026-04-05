# AI-to-Human Visibility Layer (v3 Module Plan)

This document defines the observability and debugging framework for the planned v3 module architecture in `planning/04_v3.0_modular_architecture.md`.

The core objective is simple: a human (and AI assistant) should be able to "tour the factory floor" of the system, see what each module is doing, and trace how domain objects move through module contracts.

---

## 1. Visibility goals

1. **Trace full user-critical flows** across module boundaries.
2. **Expose important runtime objects** in human-readable and raw JSON forms.
3. **Capture session and run history** (not only current in-memory logs).
4. **Allow selective module instrumentation** so debugging is high-signal, low-noise.
5. **Preserve normal UX** when developer visibility mode is off.

---

## 2. Visibility control model

## 2.1 Global flags

- `developerMode`: master UI/debug feature gate.
- `visibilityEnabled`: master telemetry/inspection gate.
- `logLevel`: `error | warn | info | debug`.

## 2.2 Per-module instrumentation toggles

Each module has an explicit on/off switch:

- `module.Yawgmoth.enabled`
- `module.CharacterTrafficker.enabled`
- `module.EnemyController.enabled`
- `module.ReadmeGuy.enabled`
- `module.LeonardoDaVinci.enabled`
- `module.BookwormyGuy.enabled`
- `module.TelemetrySystem.enabled`

Optional channel toggles:

- `channel.events`
- `channel.methods`
- `channel.queries`
- `channel.stateChanges`
- `channel.performance`
- `channel.errors`

## 2.3 Expected behavior

- With `visibilityEnabled = false`, observability overhead is minimal.
- With module toggles enabled, only selected module events are expanded.
- No mandatory gameplay UI changes are introduced by logging itself.

---

## 3. Session and run architecture

## 3.1 Session model

A **Session** starts on app load and ends on page unload/reload.

Session metadata:

- `sessionId`
- `startedAt`, `endedAt`
- `buildVersion`
- `clientInfo` (UA/device class)
- `flagsSnapshot`

## 3.2 Run model

A **Run** starts on `game:start` and ends on `game:over`, `game:victory`, or `game:restart`.

Run metadata:

- `runId`
- `sessionId`
- `stage`, `level` at start/end
- `scoreStart`, `scoreEnd`
- `endReason`
- `durationMs`

All log entries include `sessionId`; gameplay entries include `runId`.

---

## 4. Telemetry event map by module

This section specifies what should be logged so humans can understand module behavior quickly.

## 4.1 Yawgmoth

Log:

- game loop lifecycle: `loop:start`, `loop:pause`, `loop:resume`, `loop:stop`
- state transitions: `state:transition`
- event bus emissions and dispatch counts
- collision cycle summaries
- module registration/init status

Practical payloads:

- previous/new state
- frame number and delta
- event name, source, targets
- collision counts by type

Frequency guidance:

- state transitions: low
- event bus: medium/high (filterable)
- frame metrics: sampled (not every frame at full detail)

## 4.2 Character Trafficker

Log:

- player initialization
- movement summaries
- damage/heal events
- level-up/stat-boost events
- weapon changes/upgrades
- collect attempts

Practical payloads:

- health before/after
- position snapshots (sampled)
- stat multipliers changed
- weapon type/level

Frequency guidance:

- movement should be sampled or threshold-based to avoid noise.

## 4.3 Enemy Controller

Log:

- spawn timer checkpoints and spawn decisions
- enemy spawned/damaged/death/split
- attack emissions
- drop decisions and drop spawns

Practical payloads:

- enemy id/type/tier
- spawn source config key
- health before/after
- attack pattern id
- drop type/probability/result

Frequency guidance:

- high during active combat; include aggregation summaries.

## 4.4 Readme Guy

Log:

- screen shown/hidden
- start/pause/resume/restart/victory/game-over actions
- tutorial steps shown
- initialization sequence checkpoints

Practical payloads:

- screen names
- trigger source (button/hotkey/event)
- initialization step name and status

## 4.5 Leonardo Da Vinci

Log:

- frame render start/end (sampled)
- render queue size changes
- object register/update/unregister
- UI draw requests
- effect draw requests

Practical payloads:

- frame timing buckets
- object counts by type
- dropped/skipped draw markers

Frequency guidance:

- per-frame logs sampled; queue/object deltas are higher value than raw draw calls.

## 4.6 Bookwormy Guy

Log:

- query calls (`getEnemyType`, `getLevelConfig`, etc.)
- cache hits/misses if cache layer exists
- runtime update calls (`updateLevelConfig`, `updateEnemyType`)

Practical payloads:

- method name
- key query identifiers (stage-level, enemy type, weapon type/level)
- query result summary (not full giant object by default)

## 4.7 Telemetry System

Log:

- telemetry enabled/disabled changes
- module toggle changes
- export requests
- storage save/load operations
- retention/rotation events

Practical payloads:

- old/new setting values
- export format and record count
- storage timings and errors

---

## 5. Object visibility strategy ("show me what is flowing")

Important object families that must be inspectable:

1. **Player domain object** (Character Trafficker)
2. **Enemy domain objects** (Enemy Controller)
3. **Projectile/drop summaries** (Enemy Controller + collision manager context)
4. **Current level/stage config slices** (Bookwormy Guy)
5. **Run/session metadata** (Yawgmoth + Telemetry)

## 5.1 Viewer layout strategy

- **Summary list first**: compact rows/cards for fast scanning.
- **Expandable details**: richer fields without overwhelming small screens.
- **Raw JSON action** per object:
  - "View JSON"
  - "Copy JSON"
  - include truncation marker if reduced.

## 5.2 Mobile-friendly requirement

Because this is intended for mobile/PWA usage, object inspection UI should:

- default to collapsed cards,
- defer large payload rendering until expanded,
- support copy/export actions without requiring desktop devtools.

---

## 6. Log viewer requirements

The in-app telemetry viewer must support:

1. **Session selector** (current + historical)
2. **Run selector** (within selected session)
3. **Module filters** (hide/show per module)
4. **Type filters** (event/method/query/state/error/performance)
5. **Search** (event name, module, key payload text)
6. **Time-range slicing**
7. **Export options**:
   - compact (AI-chat friendly)
   - full JSON

---

## 7. Storage and retention policy

## 7.1 Minimum retention

- Persist telemetry in IndexedDB (as defined in module plan).
- Keep multiple prior sessions, not just the latest one.

## 7.2 Suggested default policy

- Keep last 20 sessions.
- Keep last 10 runs per session.
- Keep bounded log count per run (rotating cap).

## 7.3 Export policy

- Export must preserve ordering and include metadata envelope:
  - session info
  - run info
  - active flags
  - selected filters

---

## 8. Payload shaping and redaction

To keep logs useful and shareable:

- truncate very large strings/arrays,
- summarize large objects by key fields,
- mark truncation explicitly (`truncated: true`),
- redact configured sensitive fields (`token`, `secret`, `auth`, `key` patterns).

This supports copy/paste into AI contexts without token blowups.

---

## 9. Performance guardrails

1. Do not emit full per-frame full-object dumps by default.
2. Sample high-frequency channels.
3. Batch UI updates in telemetry viewer where possible.
4. Keep viewer rendering bounded (virtualized or capped list length).
5. Let module toggles disable noisy streams quickly.

---

## 10. Human + AI debugging workflow

1. Human reproduces issue and enables relevant module toggles.
2. Run is captured with session/run IDs.
3. Human filters to involved modules (for example: Yawgmoth + Enemy Controller + Character Trafficker).
4. Human exports compact or full logs.
5. AI maps logs to module contracts in `flows-and-parts.md`.
6. AI proposes targeted fixes and can request specific additional toggles if needed.

---

## 11. Acceptance criteria

This visibility layer is considered complete when:

- module-level instrumentation can be toggled without code edits,
- sessions and runs are persisted and reviewable,
- object inspector supports summary + raw JSON,
- module/type filters reduce noise effectively,
- export artifacts are practical for human-to-AI debugging,
- gameplay performance remains acceptable when visibility is off.

