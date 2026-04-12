# Factory Tour: `ui.leonardo-da-vinci`

## Mechanism story

Welcome to the rendering district of the factory. If Yawgmoth is the operations foreman and Character Trafficker is the pilot training floor, `ui.leonardo-da-vinci` is the gigantic glass-walled painting robot that turns state into visible reality sixty times per second. This module does not decide who wins, who takes damage, or what the rules are. Its job is to make all of that legible, smooth, and emotionally coherent. In architecture terms, this module should own rendering orchestration and all viewport-facing draw logic while refusing ownership of game rules. In story terms, it is the artist who never changes the script.

Picture the module as a layered conveyor stage. The bottom belt carries deep background context: color gradients, parallax stars, stage ambiance, speed streaks, and atmospheric motion. Above that, a second belt carries world objects: player ship, enemies, bullets, drops, and particles. Above that, another belt carries HUD and overlays: health meter, score, level, weapon label, start/pause/game-over surfaces. Leonardo’s first critical discipline is **order**. If order breaks, comprehension breaks. A bullet behind the background or a game-over panel under active enemies instantly turns a correct simulation into a confusing user experience.

The module’s heartbeat starts with a render request, usually once per animation frame. That request should include enough state to paint the world without asking for invasive lookups in random modules. In a mature design, Leonardo receives a stable render snapshot from orchestration. In the current mixed implementation, rendering still reaches into live objects from the monolith, but the target architecture is clear: render logic consumes state, never owns simulation mutation. This separation matters because rendering code runs frequently and should remain deterministic and low-risk.

As each frame begins, Leonardo clears the canvas. This sounds trivial, but clear strategy affects perceived smoothness. Full clear with opaque background gives stable pacing and prevents ghosting artifacts. Partial clears or translucent overlays can intentionally create trails, but those should be explicit effects, not accidental leftovers. After clear, Leonardo paints background layers. In this game style, stars and gradients give motion context that helps players gauge speed and direction even when enemies are sparse. Background cues are not decoration; they are navigation aids.

Next comes world object rendering. The player ship is painted with layered gradients, cockpit accents, engine glows, and outlines. Enemy rendering varies by type and tier. Bullets receive distinct color and geometry signatures so the player can quickly separate friend from foe and infer threat type (homing, bomb, spiral). Power-ups are not just icons; they are affordances. Their color and border treatment communicate value tier and pickup urgency in fractions of a second. Particle effects provide impact confirmation and reduce ambiguity around collisions.

Then UI overlays are rendered or toggled. HUD values synchronize with simulation state: health, score, level, weapon. Overlay states must remain coherent with game state transitions. Start screen should fully own focus before gameplay begins. Pause should visually assert suspended progression. Game over should lock in terminal feedback and replay affordance. Leonardo’s role is to ensure those layers are always visible when they should be, and never when they should not.

Finally, Leonardo may emit render metrics and completion signals. These are not gameplay events; they are instrumentation breadcrumbs that help humans inspect frame pacing and detect visual bottlenecks. If frame time spikes, if object counts explode, or if a specific draw phase dominates cost, the module should provide enough evidence to guide focused optimization without guesswork.

## Why this is tricky

Rendering is tricky because it looks simple when it works. People naturally underestimate it. But the module sits at a dangerous intersection: high frequency, high user visibility, and low tolerance for instability. A tiny inefficiency in draw loops compounds sixty times per second. A small ordering mistake creates persistent confusion. A subtle mismatch between simulation and visualization erodes trust and can be mistaken for gameplay bugs.

The first challenge is **deterministic layering under changing object counts**. During heavy combat, counts of bullets, particles, and enemies can surge. Leonardo must preserve order and readability regardless of count. The player should still distinguish threats under stress. If effects saturate the frame, critical objects become invisible, and difficulty becomes unfair not because rules changed, but because rendering clarity collapsed.

The second challenge is **state coherence during transitions**. Start -> Playing -> Paused -> Playing -> GameOver transitions are not just boolean switches; they are narrative pivots. During transitions, stale overlays or lingering world draws can create hybrid frames that mislead users (for example, active combat elements appearing beneath an assumed terminal game-over panel). Leonardo must enforce strict visibility contracts per state.

The third challenge is **balancing polish and cost**. Gradients, glows, shadows, and particles improve feel, but every effect consumes frame budget. The trick is to preserve emotional quality while staying within safe frame times. This often means implementing adaptive behavior: cap particle counts, simplify low-value effects under load, and sample expensive diagnostics rather than logging every visual micro-step.

The fourth challenge is **debug visibility without visual contamination**. In developer mode, teams want insight into render phases and object counts. But if debugging instrumentation clutters the game surface by default, it changes user perception and introduces new visual bugs. Leonardo needs a strategy where diagnostics are available through panel/log channels first, and on-canvas overlays are opt-in and explicitly scoped.

The fifth challenge is **ownership boundaries**. Rendering code often tempts developers to “just fix this simulation thing while drawing it.” That is where architecture erodes. Leonardo must avoid owning gameplay decisions like damage, progression, spawn policy, or movement logic. If rendering starts mutating game rules, debugging becomes far harder because behavior depends on frame timing side effects.

## Signals to watch

For this module, instrumentation should reveal render health without flooding logs. Focus on phase-level signals, counts, and anomalies.

Core signals:

- `render_frame_start` (`ui.leonardo-da-vinci`)
  - payload: `frameId`, `timestamp`, `state`
- `render_phase_complete`
  - payload: `frameId`, `phase` (`clear`, `background`, `world`, `ui`, `effects`), `durationMs`
- `render_frame_complete`
  - payload: `frameId`, `totalDurationMs`, `fpsEstimate`
- `render_object_counts`
  - payload: `players`, `enemies`, `bullets`, `powerUps`, `particles`
- `render_overlay_state`
  - payload: `startVisible`, `pauseVisible`, `gameOverVisible`
- `render_warning_frame_budget_exceeded`
  - payload: `frameId`, `durationMs`, `thresholdMs`
- `render_warning_effects_clamped`
  - payload: `particleCountBefore`, `particleCountAfter`
- `render_error_draw_failure`
  - payload: `phase`, `objectType`, `message`

Expected cadence:

- `render_frame_complete`: sampled (for example every 10 frames) in normal debug level.
- `render_phase_complete`: debug-level only, sampled or batched.
- warning/error events: unsampled.

Correlated upstream signals:

- `state:gameState` from orchestration (for overlay expectations).
- object lifecycle metrics from Character Trafficker and Enemy Controller (to validate counts).
- telemetry config changes that enable/disable render diagnostics.

## Healthy sequence example

Action: user clicks Start Game, plays 20 seconds of combat, pauses, resumes, then reaches Game Over.

Expected timeline:

1. `state:gameState start -> playing`
2. `render_frame_start` (state: playing)
3. `render_phase_complete` clear/background/world/ui/effects (durations all reasonable)
4. `render_object_counts` begins low, gradually increases as enemies spawn
5. periodic `render_frame_complete` samples under budget (for example <16.7ms average target zone for 60fps)
6. user pauses:
   - `state:gameState playing -> paused`
   - `render_overlay_state pauseVisible:true`
   - frame render continues but world simulation updates stop upstream
7. user resumes:
   - `state:gameState paused -> playing`
   - overlay hidden, frame pacing remains stable
8. player dies:
   - `state:gameState playing -> gameOver`
   - `render_overlay_state gameOverVisible:true`
   - no contradictory overlay combinations

Interpretation:

- Healthy Leonardo behavior means visual truth tracks state truth.
- Object counts and render time trend together but do not produce sustained budget overruns.
- Overlays appear exactly at state transitions with no stale leftovers.

## Failure cues and likely causes

1) **Symptom:** visible stutter during enemy-heavy moments; logs show frequent `render_warning_frame_budget_exceeded`.
- Likely causes:
  - particle effects not clamped
  - expensive per-object gradients/shadows in high counts
  - too many debug logs emitted per frame
- Next inspections:
  - compare phase durations to find dominant phase
  - inspect `render_object_counts` near spikes
  - verify sampling settings for render metrics

2) **Symptom:** pause screen shown but bullets/enemies still visually changing.
- Likely causes:
  - simulation not actually paused upstream
  - render path using stale mutable references unexpectedly updated elsewhere
- Next inspections:
  - verify orchestration state transition logs
  - inspect whether object updates still running while pause overlay active
  - confirm render module is not mutating object positions

3) **Symptom:** game-over overlay appears with HUD values still changing rapidly.
- Likely causes:
  - UI update loop still mutating HUD state post terminal transition
  - state transition race between update and render phases
- Next inspections:
  - `state:gameState` sequence and timing
  - `hud_update` metrics after game over trigger
  - overlay visibility events for contradictory states

4) **Symptom:** player reports “invisible bullets” or “unfair hits.”
- Likely causes:
  - bullet render style too subtle against current background
  - layering order places bullet under effect-heavy surface
  - alpha or shadow behavior suppresses visibility under load
- Next inspections:
  - render phase order and draw style for bullet types
  - visual contrast settings from Bookwormy data
  - `render_error_draw_failure` or warnings indicating skipped draws

5) **Symptom:** debug mode dramatically changes gameplay feel.
- Likely causes:
  - instrumentation overhead too high
  - on-canvas debug overlays enabled by default
  - unbounded logs or object inspector refresh frequency
- Next inspections:
  - compare frame metrics with debug mode on/off
  - ensure debug panel updates are event-driven, not heavy polling
  - clamp non-essential diagnostics to sampled intervals

In short, `ui.leonardo-da-vinci` is the module where perception becomes product. If this module is healthy, users trust the game’s feedback loop. If it is unhealthy, even correct rules feel broken. Treat it as a precision assembly line: orderly, measured, and relentlessly honest about what is happening on screen.

