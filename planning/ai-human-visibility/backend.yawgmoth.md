# backend.yawgmoth

## Mechanism story

Welcome to the central rail yard of the whole factory. If other modules are specialized assembly lines, Yawgmoth is the dispatch tower that keeps trains from colliding, stalling, or leaving the station in the wrong order. It does not exist to “own gameplay content” directly. Instead, it exists to maintain systemic coherence: stable time progression, deterministic module orchestration, explicit state transitions, and bounded failure behavior.

Picture a live shift change. The operator enters the factory and presses Start. That one user action is deceptively simple. Underneath, Yawgmoth begins a staged choreography. It confirms initialization order. It ensures data providers are reachable. It asks UI surfaces to transition from pre-game overlay into active simulation mode. It starts a timing loop and marks the first frame boundary. It dispatches input snapshots to modules that need them. It receives emissions from those modules and routes them to relevant consumers. It requests rendering work in a phase-aware order. It tracks whether the system is in a state where all this should continue, pause, or halt.

That is the first important lens: Yawgmoth is not a content generator, it is a control-loop governor. A healthy governor makes everything else look easy. An unhealthy one creates phantom bugs everywhere because every module sees distorted timing, duplicated events, racey state, or partial initialization.

Now imagine the next 5 seconds of active gameplay as a conveyor of pulses:

1. **Frame Tick Arrives**  
   Yawgmoth receives a browser frame callback and computes delta-time against previous tick.

2. **State Gate Check**  
   It verifies whether game state allows simulation updates (playing) or only presentation updates (paused overlay) or no updates (game over).

3. **Input Snapshot Publish**  
   It captures current input model and publishes immutable snapshot for module use.

4. **Simulation Update Dispatch**  
   It triggers module updates in a defined order so one module is not reading stale state from another unpredictably.

5. **Cross-Module Event Routing**  
   During updates, modules emit events. Yawgmoth routes these events, ensures subscribers are called safely, and isolates failures.

6. **Collision Coordination (if enabled this tick)**  
   It executes or delegates collision manager logic and transforms overlap detections into domain events.

7. **Render Phase Dispatch**  
   It packages render requests and forwards to UI renderer module(s), preserving order and completeness.

8. **Telemetry Emit**  
   It logs phase timings and state markers for diagnostic visibility.

9. **Loop Continuation**  
   It schedules next tick unless halted.

This conveyor model matters because it explains why bugs in orchestration feel chaotic: every phase has downstream consumers. If phase boundaries blur, debugging becomes guesswork because no one can trust what “current frame state” means.

Yawgmoth also acts as the official state machine conductor. A state machine is not just enum values in memory; it is permission logic for allowed transitions and side effects. For example, a pause event during start screen may be invalid. A resume action from game-over may be invalid. A restart action from paused may require a two-step transition. If Yawgmoth treats these as casual toggles instead of governed transitions, UI and simulation can diverge: overlays say paused while simulation still runs, or simulation stops while overlays say playing.

Another core mechanism is dependency injection governance. Modules should receive only what they need: event bus, data interfaces, config, and maybe render gateways. Yawgmoth controls this wiring. If wiring is ad hoc, modules quietly acquire hidden dependencies and the architecture collapses into tangled ownership. In a disciplined setup, Yawgmoth gives each module a contract-shaped dependency set and blocks accidental cross-wiring.

From an operational perspective, Yawgmoth is where resilience policy belongs. If a non-critical module throws during a tick, should the entire loop crash? Usually no. Yawgmoth can isolate, log, degrade gracefully, and continue where safe. Without this containment layer, a single throw in one path can terminate the entire user session. You can think of this as bulkhead design in a ship: one compartment flooding should not sink the vessel immediately.

Finally, Yawgmoth is the best place to attach global observability semantics: phase timing, queue depth indicators, event throughput, dropped-event counters, state transition audits, and “long frame” warnings. Other modules emit domain details; Yawgmoth emits system health details. Together they form a complete factory tour: content flow plus infrastructure flow.

In short, backend.yawgmoth is the module that makes modular architecture real at runtime. If every other module is a musician, Yawgmoth is the conductor maintaining tempo, entry order, and score fidelity. Remove the conductor and each musician may still play notes, but the performance disintegrates.

## Why this is tricky

Yawgmoth is difficult because its failures are usually indirect. It can look fine in static code review while creating runtime instability that appears in other modules.

The first tricky area is **temporal correctness**. Frame loops are simple until they are not. Delta-time spikes, tab throttling, debug pauses, and long GC frames can all distort updates. If Yawgmoth does not bound or normalize delta-time behavior, simulation can leap unexpectedly (teleporting objects, skipped collisions, exaggerated damage windows). That creates “impossible” bugs that are really orchestration-time bugs.

The second tricky area is **transition correctness**. State machines are often under-specified. When teams move quickly, “just flip state string” is common and convenient. But each transition has side effects: overlay visibility, input gating, simulation tick behavior, audio behavior, and telemetry boundaries. Missing one side effect leads to split-brain UI vs simulation behavior.

Third is **event fan-out control**. Event buses can become fire hoses. If Yawgmoth routes events without backpressure, deduping, or priority awareness, noisy emitters can starve important handlers. Conversely, if it over-throttles, critical events get dropped. Balancing reliability and performance is non-trivial, especially under high entity counts.

Fourth is **failure containment policy**. Catching everything can hide bugs; catching nothing crashes the app. Yawgmoth must choose a middle path: contain non-fatal failures, surface diagnostics with enough context, and escalate truly fatal faults with deterministic shutdown or fallback behavior.

Fifth is **boundary preservation under pressure**. During late-stage fixes, it is tempting to add “just one direct call” from one module to another bypassing the orchestrator. Each shortcut weakens architecture integrity and slowly re-monoliths the runtime. Yawgmoth must remain the communication hub if modularity claims are to remain true.

## Signals to watch

- `state_transition_attempted`  
  Includes `from`, `to`, `trigger`, and `allowed` boolean.

- `state_transition_applied`  
  Includes `from`, `to`, `durationMs`, and side effects list.

- `frame_tick` (sampled)  
  Includes `deltaMs`, `frameNumber`, `state`, `activeModules`.

- `frame_phase_timing`  
  Includes `inputMs`, `updateMs`, `collisionMs`, `renderDispatchMs`, `totalMs`.

- `long_frame_detected`  
  Triggered when total frame cost exceeds threshold.

- `event_routed` (sampled or aggregated)  
  Includes event name, source module, subscriber count, route time.

- `event_handler_error`  
  Includes event name, target handler/module, error signature.

- `module_update_error`  
  Includes module id, phase, and continuation decision.

- `dependency_wiring_complete`  
  Emitted once with module registry and dependency map hash.

- `loop_pause_applied` / `loop_resume_applied` / `loop_stopped`  
  Lifecycle markers that define user-visible loop control boundaries.

## Healthy sequence example

User clicks Start:

1. `state_transition_attempted(start -> playing, trigger=start_click, allowed=true)`
2. `dependency_wiring_complete(modules=7)`
3. `state_transition_applied(start -> playing)`
4. `loop_resume_applied(reason=start_game)`
5. `frame_tick(frame=1, deltaMs=16.7, state=playing)`
6. `frame_phase_timing(update=4.2, collision=1.4, renderDispatch=1.1, total=8.3)`
7. `event_routed(enemy_spawn_request, subscribers=1)`
8. `frame_tick(frame=2...)`

During pause:

1. `state_transition_attempted(playing -> paused, trigger=key_p, allowed=true)`
2. `state_transition_applied(playing -> paused)`
3. `loop_pause_applied(reason=user_pause)`
4. Subsequent frame metrics indicate simulation update phase skipped or near-zero.

This sequence indicates that orchestration is coherent: transitions are explicit, loop state aligns with UI semantics, and phase timings are bounded.

## Failure cues and likely causes

- **Cue:** frequent `long_frame_detected` with high `updateMs`  
  **Likely causes:** unbounded per-frame work in one module, runaway event fan-out, no sampling on heavy telemetry.

- **Cue:** `state_transition_attempted` allowed=true but no `state_transition_applied`  
  **Likely causes:** exception in transition side-effect pipeline, transition function returning early.

- **Cue:** paused UI visible but `frame_phase_timing.updateMs` remains high  
  **Likely causes:** simulation gating not bound to state, debug pause and game pause flags diverged.

- **Cue:** repeated `event_handler_error` for same event/module pair  
  **Likely causes:** contract mismatch in payload schema, subscriber not resilient to null/empty fields, ordering assumptions violated.

- **Cue:** modules report stale state while renderer shows newer state  
  **Likely causes:** update and render dispatch order drift, mutable shared references escaping snapshot discipline.

- **Cue:** occasional total loop halt without explicit `loop_stopped`  
  **Likely causes:** uncaught exception escaping top frame callback, requestAnimationFrame not re-scheduled after failure branch.

When these cues appear, first inspect Yawgmoth phase timings and transition logs before digging into downstream modules. In many incidents the apparent module bug is only a symptom of orchestration drift.
