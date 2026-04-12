# backend.telemetry-system Factory Tour

## Mechanism story

Welcome to the backend.telemetry-system wing, where the factory records its own heartbeat without getting in the way of production. If Yawgmoth is the conductor and Bookwormy Guy is the archivist, Telemetry System is the black-box recorder, tour headset, and control-room timeline all at once. Nothing in this wing exists to create user-facing gameplay directly; everything exists so humans and AI collaborators can explain what happened, in what order, under what conditions, and with what consequences.

The mechanism starts before the first laser bolt is fired. On initialization, Telemetry System opens a session and stamps it with identity: session id, start time, build marker, environment metadata, and configuration posture (enabled state, log level, module toggles, type toggles). That sounds administrative, but it is foundational. Without session identity, logs from one run blend into another, and the tour guide cannot tell you whether an anomaly is a regression from this run or leftover noise from a previous test.

From there, the system acts as a selective intake manifold. It receives events from direct logging calls (`logEvent`, `logStateChange`, `logMetric`, `logError`) and proxy-wrapped method calls (`logCall`). It does not simply accept all inputs. First it checks global enablement. Then it checks event type toggle. Then it checks module enablement. Finally it checks severity threshold. Only after passing all gates does an entry become part of the official timeline.

That gate sequence is critical to keep the factory tour useful. In early systems, teams often run into two extremes: either nothing is logged and incidents are blind, or everything is logged and signals drown in noise. Telemetry System’s mechanism explicitly avoids both. It allows near-silent normal mode and highly focused diagnostic mode, with selective expansion when needed.

Once an entry is admitted, it is normalized into a common schema. Even if the source is a freeform message, the system adds structure fields like module, action, severity, timestamp, and summary. Data payloads are serialized with truncation rules to prevent runaway payload size. This preserves AI usability: a giant nested object that explodes token count is converted into bounded evidence while retaining context.

The timeline then branches into two channels: real-time stream and session persistence. The stream side notifies subscribers immediately, typically debug panel components. This is how humans get a live tour: as events happen, they are rendered in sequence. The persistence side batches writes using debounced scheduling so telemetry storage does not become a per-event performance tax. In this architecture, persistence is best-effort and non-blocking. If local storage is quota-limited, the system degrades gracefully by pruning sessions and limiting per-session log volume, rather than crashing core gameplay.

Session persistence also does more than “save logs.” It saves configuration context so the next session can restore the same visibility posture. If the human had disabled noisy module calls yesterday and set log level to `info`, today’s session can start with that same shape. This continuity matters in long debugging efforts where repeating setup friction wastes time and causes inconsistent evidence.

Another mechanism branch is export. Telemetry System provides full JSON export and compact export. Full export is the raw archive. Compact export is the conversation payload: bounded, sorted, and summarized for quick transfer into AI assistance contexts. Compact format usually includes session meta, current toggles, warning/error counts, and a trimmed timeline tail. This is not cosmetic; it is an operational bridge between runtime evidence and reasoning systems.

The system also manages module discovery as a living registry. Modules are registered explicitly (`registerModule`) or inferred from call wrappers and event sources. That registry powers toggle UX and reporting. As the app evolves and new modules appear, telemetry controls do not require constant hand edits; the module list adapts and remains inspectable.

Finally, Telemetry System is the standards enforcer for narrative alignment. The AI Modularization Standard demands that runtime evidence match flow narratives and module contracts. This module is the mechanism that makes that test possible. If the critical flow says “start game -> state playing -> enemy spawn -> collision -> score update,” telemetry should reveal that sequence in-order, with timestamps and module boundaries that can be inspected and validated.

So the tour summary is this: backend.telemetry-system is not merely “a log list.” It is the selective intake, normalization, filtering, streaming, persistence, and export spine that turns raw activity into diagnosable evidence. It lets teams ask not only “did it fail?” but “where in the control loop did expectations diverge?”

## Why this is tricky

Telemetry always looks easy until it has to be both powerful and safe. The first tricky constraint is observer effect. Adding observability can change timing and behavior. In fast game loops, high-frequency logging can perturb frame cadence. If not controlled, instrumentation itself can create new bugs. That means Telemetry System must stay lightweight by default and must provide sampling, filtering, and bounded serialization to prevent itself from becoming the bottleneck.

Second tricky area: dynamic verbosity management. Different incidents require different resolution. A UI state mismatch might need state transitions only. A weapon-switch race might need debug-level call logging for specific modules. A persistent storage issue might need session-level metadata plus export checks. One static logging profile will fail at least half of these. The system must let humans tune granularity quickly, without restart and without code edits.

Third tricky area: schema drift. As teams iterate with AI assistance, event names and payload shapes can fragment. If each module logs in an ad-hoc format, cross-module timeline analysis collapses. Telemetry System must normalize enough fields to keep coherence while still allowing module-specific payload details. This balance is subtle: over-normalize and you lose context; under-normalize and you lose comparability.

Fourth: persistence reliability under browser constraints. Local storage and IndexedDB have quota and lifecycle quirks. Incognito modes, storage pressure, and cross-tab interactions can all affect behavior. Telemetry cannot assume persistent writes always succeed. It needs fallback paths and bounded retention strategies that keep core operations resilient.

Fifth: human factors. A telemetry stack that captures everything but cannot be navigated is functionally equivalent to no telemetry. The tricky part is that the data layer and UI layer must co-design controls. Module toggles, session selectors, severity filters, and search semantics must map cleanly to data indexing in the telemetry backend. If UI asks for filters the backend cannot efficiently provide, the experience degrades.

Sixth: AI transfer constraints. Modern debugging often includes sharing logs with AI. Raw logs can exceed context windows quickly. Compact export needs to keep enough signal for diagnosis while controlling token footprint. That requires summarization choices that are not obvious: what to keep in tail entries, how to represent dropped counts, and when to include payload previews.

Seventh: trust boundaries. Telemetry can include sensitive or noisy data if modules emit unbounded payloads. The system must truncate large strings, constrain object size, and avoid accidentally capturing user-sensitive data. This is partly technical and partly governance.

In short, telemetry is tricky because it sits at the intersection of performance, correctness, human usability, and diagnostic transfer. backend.telemetry-system must maintain all four simultaneously.

## Signals to watch

Use these signals as the primary gauges when touring telemetry behavior:

- `telemetry enabled` state (global): confirms whether events should be flowing at all.
- `logLevel` and type toggles: explain why expected events may be absent.
- module enablement map: identifies whether a module is intentionally muted.
- session lifecycle markers:
  - session start
  - session id changes
  - session metadata restoration
- persistence indicators:
  - write debounce activity
  - fallback-to-pruned-write conditions
  - session count and per-session log counts
- event volume metrics:
  - total events admitted
  - rejected-by-filter counts (if implemented)
  - dropped-by-cap counts
- export usage:
  - full export action count
  - compact export action count
  - compact payload character size
- error channel:
  - telemetry listener failures
  - serialization failures
  - storage write failures

Correlate these with module-level behavior. For example, if Game logs are visible but Player logs are missing, check module toggle and severity threshold before assuming Player logic failed.

## Healthy sequence example

Here is a healthy operational timeline for one debugging run:

1. Session starts with a new `sessionId`; metadata includes current build marker.
2. Config restore applies last-known log level and module/type toggles.
3. User opens debug panel; UI fetches session summaries and selects current session.
4. Game initialization emits expected lifecycle events; they appear in real-time stream.
5. User switches to `info` level; verbose debug call events reduce, major events remain.
6. User disables one noisy module; timeline immediately becomes clearer while other modules continue.
7. During gameplay, periodic frame metrics appear sampled (not every frame).
8. User copies compact logs; compact export reports bounded character count and recent timeline.
9. Session persists successfully; on reload, prior session remains selectable in history.

Interpretation:
- If all nine happen, telemetry is healthy and operationally useful.
- The most important property is consistency between toggle actions and resulting timeline shape.

## Failure cues and likely causes

Watch for these cues and probable root causes:

1. **No logs at all in active session**
   - Likely causes:
     - global telemetry disabled
     - all types disabled
     - high severity threshold suppressing `debug/info`
     - active session filter selecting an old or empty session

2. **Only some modules appear, unexpectedly**
   - Likely causes:
     - module toggles disabled for missing modules
     - module not registered (naming mismatch)
     - wrapper bypassed, so calls are not instrumented

3. **Logs appear live but disappear after reload**
   - Likely causes:
     - persistence writes failing due to quota
     - storage key collisions or serialization errors
     - pruning aggressively due to oversized sessions

4. **Massive lag in debug mode**
   - Likely causes:
     - excessive high-frequency logging without sampling
     - payload serialization on huge objects
     - too many UI subscribers doing heavy render work

5. **Exported compact log is unhelpful**
   - Likely causes:
     - over-truncation of action context
     - wrong filter/session selected at export time
     - severity/module filters hiding needed events

6. **Event order appears inconsistent**
   - Likely causes:
     - mixed timestamp sources or clock drift assumptions
     - asynchronous emission from different modules without causal markers
     - using only tail logs after cap trimming

7. **Repeated telemetry errors in timeline**
   - Likely causes:
     - listener callback throwing
     - serializer encountering unsupported cyclic structures
     - malformed payload contracts from emitting modules

When failures appear, inspect in this order:
1) global enabled and log level,  
2) active session and filter state,  
3) module/type toggles,  
4) persistence fallback behavior,  
5) emitter-side contract correctness.

That order prevents chasing phantom bugs caused by configuration rather than runtime logic.

