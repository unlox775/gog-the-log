# ui.readme-guy Factory Tour

Welcome to the front-of-house wing of the factory: `ui.readme-guy`. If the game were a massive production facility, this is the lobby, the onboarding desk, the safety briefing room, and the final checkout counter all combined into one polished station. Most architecture mistakes happen because teams underweight this module: they treat UI shell behavior as “just buttons and overlays,” then accidentally let lifecycle, game-state, and orchestration logic leak into everywhere else. This tour will show why `ui.readme-guy` is not a cosmetic extra; it is the control gate that keeps user intent synchronized with system state.

The first mental model to lock in is ownership. `ui.readme-guy` owns the *experience transitions* that frame a gameplay session:

- cold entry into the app (start screen visible, game world not yet active),
- warm entry into active play (start hidden, HUD and world active),
- temporary suspension (pause),
- terminal state (game over),
- and restart (new session intent).

It does **not** own simulation internals like bullets, enemies, or collision math. It does not own rendering algorithms. It does not own persistence. It owns user-facing control surfaces and the transition choreography between high-level UI states.

In concrete terms, this module is the part that ensures when a human says “start,” “pause,” or “play again,” those words become deterministic state transitions and not ad hoc flags. It is a translator between human intent and orchestration logic.

---

## 1) Mechanism story

Picture yourself standing with a visitor at the factory entrance. In front of you is a giant illuminated console labeled *Session Control*. On this console are physical toggles:

- `START GAME`
- `PAUSE/RESUME`
- `RESTART`
- and supporting visual indicators for screen state.

`ui.readme-guy` is the operator at this console.

### Entry phase

At app load, the module ensures the start screen is visible and explainable. This includes title, controls, and onboarding context. In many systems, this information is static HTML, but from a factory perspective it is still active logic because it defines initial conditions: “the user has not yet started a run.” This state must be explicit. If this module does not define it clearly, other modules make assumptions and start early.

When the user hits Start (button or equivalent key action routed from input handling), `ui.readme-guy` does *three jobs in sequence*:

1. marks UI state transition from `start` to `playing`,
2. hides relevant overlays and reveals active session surfaces,
3. emits canonical event(s) so orchestrator and simulation modules begin session initialization.

The crucial point is that this module does not manually spin up enemies, place player entities, or reset physics itself. It requests transition via contract and allows orchestrator/backend domains to do their jobs.

### Active session framing

Once gameplay is active, `ui.readme-guy` still matters. It keeps the shell coherent:

- pause overlay behavior,
- game-over overlay behavior,
- restart affordances,
- and potentially tutorial or contextual hints.

Every one of those states is a user-facing truth claim. If pause overlay appears while simulation still runs, trust is broken. If game-over screen shows stale score, trust is broken. If restart button exists but does not emit deterministic intent, trust is broken.

### Pause lifecycle

During pause, this module coordinates what the human sees and what the system promises:

- pause screen visible,
- “resume” action understandable,
- no accidental overlapping overlays.

It does not itself freeze every subsystem by force. Instead, it emits/requests state change through orchestration pathways and validates UI reflects that state.

### Terminal and restart lifecycle

When the run ends, `ui.readme-guy` moves the user to final state with summary context (score, replay affordance). Restart means full *intent reset* from user perspective. That intent must map to session-reset mechanics downstream.

From factory-tour language: the visitor has completed one production cycle, received output report, and now chooses whether to begin another cycle. The control booth must reset all displays to coherent defaults before reopening the line.

---

## 2) Why this is tricky

This module looks simple from the outside, but it is one of the easiest places to create systemic confusion. The tricky parts are not visual polish; they are timing and authority.

### Tricky constraint A: split authority between UI and orchestrator

The UI module must represent state truthfully, but orchestrator owns authoritative runtime state transitions. If `ui.readme-guy` gets too weak, screens lag behind state. If it gets too strong, it starts mutating backend behavior directly and creates hidden coupling.

You need a crisp contract:

- UI emits intent and renders declared state.
- Orchestrator/backend confirm transitions and domain effects.

### Tricky constraint B: multiple input paths for same intent

Start can come from button click or keyboard path. Pause can come from keyboard and debug tooling. Restart can come from button or potentially key binding. If all of these routes mutate UI directly, race conditions appear.

The module must normalize intent into a single flow so one action path does not skip observability or state-guard checks.

### Tricky constraint C: overlay exclusivity

It is deceptively easy to end up with overlapping overlays (start + pause, game-over + pause, etc.). This is a classic “UI state machine drift” problem. The module must enforce mutually exclusive screen states.

### Tricky constraint D: synchronization with asynchronous systems

In richer apps, “start game” may trigger async preload, telemetry session boot, or module warmup. If the UI flips to playing immediately but backend has not committed transition, users get dead frames or broken first interactions.

Even in this game, the architectural standard should treat transition as a handshake rather than a visual-only flip.

### Tricky constraint E: instrumentation noise

Because this module is touched often (buttons, key toggles, screen state updates), naive logging can flood telemetry and hide meaningful events. Visibility must be scoped:

- log intent actions and state transitions,
- avoid logging every DOM class change unless diagnosing a specific bug.

---

## 3) Signals to watch

In a proper factory tour, you do not just stare at conveyor belts. You monitor gauges. For `ui.readme-guy`, the gauges are intent and transition signals.

Core signals:

- `ui:start_requested`
- `ui:start_screen_hidden`
- `ui:screen_changed` with payload `{from, to}`
- `ui:pause_requested`
- `ui:resume_requested`
- `ui:game_over_presented`
- `ui:restart_requested`

Support signals:

- `ui:controls_rendered`
- `ui:overlay_conflict_detected`
- `ui:action_ignored_due_to_state` (for invalid presses)

Metrics:

- transition latency from intent to visible state confirmation,
- count of ignored actions (useful for diagnosing stuck state),
- number of overlay conflicts (should be zero in healthy operation).

Interpreting signal quality:

- If state change signals are present but visible overlay does not match, UI rendering path is suspect.
- If intent signals fire repeatedly with no state progression, orchestrator handshake may be broken.
- If restart is requested but start-screen remnants persist, exclusivity enforcement failed.

---

## 4) Healthy sequence example

### Normal start to game-over to restart sequence

1. `ui:controls_rendered` (initial shell established)
2. `ui:screen_changed {from:null, to:start}`
3. user clicks start
4. `ui:start_requested`
5. `ui:screen_changed {from:start, to:playing}`
6. `ui:start_screen_hidden`
7. (orchestrator/simulation runs; unrelated signals continue)
8. session ends
9. `ui:game_over_presented {score:...}`
10. `ui:screen_changed {from:playing, to:gameOver}`
11. user clicks restart
12. `ui:restart_requested`
13. `ui:screen_changed {from:gameOver, to:playing}`
14. terminal overlay hidden, active shell resumed.

A healthy trace has clear, sparse transitions and no contradictory overlays.

---

## 5) Failure cues and likely causes

### Cue: Start button does nothing visually

Likely causes:

- listener not bound,
- action ignored due to stale state guard,
- emitted intent not consumed by orchestrator.

What to inspect next:

- presence of `ui:start_requested`,
- immediate `ui:screen_changed` absence,
- orchestrator transition logs.

### Cue: Pause overlay appears, game still updates

Likely causes:

- UI changed without authoritative game-state transition,
- pause intent path bypassed orchestrator.

What to inspect:

- compare `ui:pause_requested` with backend/game-state change signals,
- verify pause path is unified across key and button routes.

### Cue: Game-over screen appears with wrong score

Likely causes:

- stale data read path,
- race between terminal event and score finalization.

What to inspect:

- payload attached to `ui:game_over_presented`,
- timing between final score mutation and UI presentation.

### Cue: Restart leads to mixed old/new UI state

Likely causes:

- overlay exclusivity not enforced,
- partial reset path skips one screen state mutation.

What to inspect:

- `ui:screen_changed` chain around restart,
- overlay conflict detector signals.

---

## Closing tour guide note

If someone asks “why invest so much detail in a UI state module,” the answer is simple: this is where user trust is minted or lost. When `ui.readme-guy` is healthy, the entire factory feels coherent even during heavy internal complexity. When it is weak, every other module looks unreliable because users judge correctness through transitions they can see.

In this architecture, treat `ui.readme-guy` as the official narrator of session boundaries. It should never secretly run the machines, but it must always clearly announce which machine state the user is currently inside.
