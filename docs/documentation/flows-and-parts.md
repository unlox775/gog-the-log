# Flows and Parts

This document defines the core user flows and architecture parts for the current repository implementation.

## Scope and current-state assumptions

- Source of truth for behavior: `docs/index.html`, `docs/game.js`, and active modules under `docs/modules/`.
- The runtime is currently a vanilla JavaScript canvas game (not a React UI).
- The app includes a telemetry system and an in-app debug panel, but does not yet implement full modular orchestration from the v3 planning docs.
- This document focuses on the app that actually runs today.

---

## Ubiquitous language (shared terms)

- **Session**: One page load lifecycle from first script execution until reload/navigation away.
- **Run**: A single gameplay attempt from Start to Game Over (or manual restart).
- **Game shell**: The visible UI container (`gameContainer`) and overlays (`startScreen`, `pauseScreen`, `gameOverScreen`).
- **Combat loop**: Continuous update-render cycle where player, enemies, bullets, power-ups, and collisions are processed.
- **Data store**: `BookwormyGuy`, the query interface for config, weapons, and enemy definitions.
- **Telemetry log entry**: Structured event/call/error record emitted by `TelemetrySystem`.
- **Debug panel**: On-screen tooling (`DebugPanel`) opened via the bug icon to inspect logs/screenshots and export logs.

---

## Primary critical flow (core product value)

### Critical Flow: Start game and complete a full combat run

1. **Load the game shell and baseline UI state.** The browser loads `index.html`, renders the canvas and core overlays, and injects `game.js`. The `Game` instance initializes input listeners, stars/background systems, audio context, telemetry, debug panel, and initial `Player` state from `BookwormyGuy`.

2. **Enter gameplay from the start screen.** The user clicks START GAME (or presses Space), transitioning the app from `start` to `playing`. Front-end overlays update, state arrays reset, and a fresh `Player` object is created with `dataStore` access so weapon stats can resolve through module contracts.

3. **Control movement and combat interactions in real time.** During each frame, player movement and firing input are evaluated, bullets are produced, and motion for enemies/power-ups/particles advances. The front-end canvas is continuously re-rendered while gameplay state remains coherent inside the game domain objects.

4. **Spawn and resolve enemy encounters through data-backed definitions.** Enemy instances are spawned using type selection and are initialized using `BookwormyGuy.getEnemyType(...)`. Enemy movement, attack behavior, and tier properties flow from this contract, ensuring gameplay tuning remains centralized in data modules instead of duplicated UI logic.

5. **Apply collisions, scoring, and power-up outcomes.** Collision checks resolve bullet hits, enemy destruction, player damage, drops, and power-up collection. The HUD updates score, health bar, level, and weapon label. This step is where most game value is realized: moment-to-moment challenge with visible feedback loops.

6. **Maintain feedback continuity through audio and effects.** Sound cues, explosions, and particle effects are emitted as state changes occur. These are user-facing confirmation signals for combat outcomes and pacing, keeping the core loop understandable even under high object density.

7. **Conclude the run and present terminal state.** When player health reaches zero, the app enters `gameOver`, displays final score, and exposes replay controls. This closes the full run path and confirms the end-to-end value proposition from onboarding to loop execution to terminal outcome.

8. **Restart to re-enter the same validated path.** PLAY AGAIN reuses the same booted runtime and begins a new run with reset state while retaining session-level tooling (debug panel, telemetry runtime). This supports rapid repeatability of the core experience.

---

## Secondary and tertiary flows

### Secondary Flow A: Upgrade and weapon progression during a run

1. **Collect or switch combat capabilities.** The player picks up power-ups or switches weapon slots (1-4 / numpad), triggering explicit weapon-selection behavior in `Player.switchWeapon(...)` and stat refreshes through `BookwormyGuy`.

2. **Resolve capability recalculation through module contracts.** Weapon stats (`fireRate`, `damage`, projectile count, visuals) are fetched via `getWeapon(...)` and `getWeaponVisualData(...)`. Front-end combat behavior changes immediately while keeping balance data decoupled from rendering/input concerns.

3. **Reflect progression in combat output and HUD.** Shot patterns, projectile density, and damage outcomes evolve, then surface through visible gameplay and HUD text updates. This gives users the second major value stream: improved agency and progression inside repeated runs.

### Secondary Flow B: Inspect and export a debug session

1. **Open visibility tooling without leaving gameplay context.** The user toggles the bug icon, sliding in `DebugPanel` while game state can continue or be paused. This creates a direct bridge from player-facing behavior to engineering-facing inspection.

2. **Review logs and screenshot timeline for a specific run/session.** The panel streams telemetry entries and captured screenshots, allowing immediate correlation between in-game events and logged module interactions from a single session timeline.

3. **Export logs for human-AI troubleshooting.** The user clicks Export Log to download structured JSON from `TelemetrySystem.exportLogs()`, enabling copy/share workflows for debugging conversations and preserving exact event history for analysis.

### Tertiary Flow: Pause/resume and state-safe interruption

1. **Pause gameplay intentionally.** The player uses pause controls (`P`) or debug pause to freeze update progression while maintaining rendered state and overlays.

2. **Inspect state without mutation pressure.** With updates halted, users can examine logs/screenshots and then resume without full session restart.

3. **Return to active loop predictably.** Resume restores run continuity, preserving gameplay state and avoiding hidden resets.

---

## Parts catalog (front-end and back-end)

The list below names major parts used by the current implementation and captures their primary contracts.

### Front-end components (major surfaces)

#### `gameContainer` (shell)
- Hosts canvas and all overlays.
- Controls layout shift when debug panel opens.
- Main responsibility: persistent visual frame for all game states.

#### `gameCanvas` (primary interaction surface)
- Renders all gameplay entities each frame.
- Contract: receives state from `Game.render()` and domain objects (`Player`, `Enemy`, `Bullet`, `PowerUp`, `Particle`).
- No direct business-state ownership; visual output only.

#### HUD (`#hud`, health/score/weapon/level, mute button)
- Displays run-critical status.
- Contract: updated through `Game.updateUI()`.
- Sub-elements: `healthFill`, `scoreValue`, `weaponType`, `levelValue`, `muteButton`.

#### Overlay screens (`startScreen`, `pauseScreen`, `gameOverScreen`)
- Drive lifecycle transitions for onboarding, interruption, and termination.
- Contract: visibility toggled by `Game.startGame()`, `Game.togglePause()`, `Game.gameOver()`.

#### Debug Panel (`DebugPanel`)
- Provides runtime observability UI (logs, screenshots, export, pause control).
- Contract: subscribes to telemetry stream and manipulates game pause through safe API hooks.

---

### Back-end/domain modules and services (UI-agnostic responsibilities)

#### `Game` (runtime orchestrator in `docs/game.js`)
- Owns global game state and frame loop.
- Key contracts:
  - `init()`, `gameLoop()`, `update(deltaTime)`, `render()`
  - `startGame()`, `restartGame()`, `togglePause()`, `gameOver()`
  - `checkCollisions()`, `spawnEnemy()`, `updateUI()`
- Coordinates front-end surfaces with domain object updates.

#### `BookwormyGuy` (data store)
- Centralized query layer for config and balancing data.
- Key contracts:
  - `getGameConfig()`, `getPlayerBaseStats()`
  - `getWeapon(weaponType, level)`, `getWeaponVisualData(weaponType)`, `getWeaponTypes()`
  - `getEnemyType(type)`, `getEnemyTypes()`
  - `getLevelConfig(...)`, `getStageConfig(...)`, `getBossConfig(...)`
- Serves as primary business-data module consumed by gameplay logic.

#### `TelemetrySystem` (event/call/error log service)
- Captures structured runtime observability data.
- Key contracts:
  - `logCall(...)`, `logEvent(...)`, `logError(...)`
  - `subscribe(callback)`, `getLogs()`, `getFilteredLogs(filter)`
  - `clearLogs()`, `exportLogs()`, `setEnabled(enabled)`
- Provides compact serialization guardrails for payload safety.

#### `wrapWithTelemetry` (proxy-based instrumentation harness)
- Wraps module instances and logs method calls automatically.
- Contract: `wrapWithTelemetry(moduleInstance, moduleName, telemetrySystem)`.
- Current use: `BookwormyGuy` is wrapped before being consumed by game runtime.

#### `Player`
- Owns movement, firing, upgrades, weapon-switching, and health state.
- Key contracts:
  - `update(...)`, `shoot()`, `switchWeapon(...)`, `updateWeaponStats()`
  - `takeDamage(...)`, `heal(...)`, `upgradeWeapon()`, `upgradeShip(...)`

#### `Enemy`
- Owns enemy-type behavior, movement/attack patterns, and damage/death state.
- Key contracts:
  - `update(...)`, `shoot()`, `takeDamage(...)`, `render(...)`
- Reads enemy definitions through `BookwormyGuy` contract at construction.

#### `Bullet`, `PowerUp`, `Particle` (domain entities)
- Encapsulate projectile, collectible, and effect behavior.
- Key contracts:
  - `update(...)`, `render(...)`
  - `PowerUp.apply(player)` for upgrade outcomes.

---

### Environmental/plumbing modules (cross-cutting harnesses)

These are foundational services used across flows but not primary business modules:

- **Input capture harness** (document/canvas event listeners in `Game.setupEventListeners()`).
- **Audio harness** (`AudioContext` plus procedural sound generation).
- **Local storage harness** (`debugPanelOpen` persisted by `DebugPanel`).
- **Animation timing harness** (`requestAnimationFrame` loop and delta time calculations).

---

## Planned-but-not-active modules (important distinction)

Files such as `yawgmoth.js`, `character-trafficker.js`, `enemy-controller.js`, `readme-guy.js`, and `leonardo-da-vinci.js` exist as architectural placeholders but are not currently driving runtime behavior. The active critical path remains centered on `docs/game.js` + `BookwormyGuy` + telemetry/debug modules.
