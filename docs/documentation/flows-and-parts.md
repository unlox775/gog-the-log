# Flows and Parts (v3 Module Plan)

This document is the canonical flow-and-architecture map for the planned v3 modular system defined in:

- `planning/04_v3.0_modular_architecture.md`

It intentionally uses the module names and contracts from that plan as the source of truth:

1. Character Trafficker  
2. Enemy Controller  
3. Readme Guy  
4. Leonardo Da Vinci  
5. Bookwormy Guy  
6. Yawgmoth  
7. Telemetry System

---

## Ubiquitous language (shared module vocabulary)

- **Yawgmoth**: orchestration hub, event bus owner, game loop coordinator, state machine owner.
- **Readme Guy**: pre-game and screen-state module (start, pause, game over, tutorial, restart).
- **Character Trafficker**: player domain owner (movement, health, level, upgrades, collection interactions).
- **Enemy Controller**: enemy domain owner (spawning, movement patterns, attacks, lifecycle, drops).
- **Leonardo Da Vinci**: rendering owner (background, objects, HUD, overlays, effects).
- **Bookwormy Guy**: pure data/config store and the single source of game definitions and constants.
- **Telemetry System**: inter-module observability plane (events, methods, queries, state changes, metrics).
- **Game Session**: one app runtime from load to unload.
- **Run**: one playable attempt from start to game-over/victory/restart.

---

## Critical path (primary value flow)

### Critical Flow: Start a run, survive core loop, complete a level transition

1. **Boot orchestration and module graph.** The app initializes Yawgmoth as the top-level coordinator, builds the event bus, initializes Telemetry System, and constructs module dependencies so every domain module receives `eventBus` and `dataStore` through explicit contracts instead of direct cross-calls.

2. **Present startup experience through Readme Guy.** Readme Guy shows the start screen and controls/tutorial summary while Leonardo Da Vinci renders required UI surfaces. At this stage, the front-end experience is onboarding and intent capture, while backend modules are initialized and waiting for `game:start`.

3. **Trigger game start and state transition.** User taps START (or start input), Readme Guy emits `game:start`, and Yawgmoth transitions state from `start` to `playing`. This is the authoritative transition point that gates initialization ordering and run-scoped telemetry session metadata.

4. **Load level and player baselines from Bookwormy Guy.** Character Trafficker requests base player stats and upgrade definitions; Enemy Controller requests level/stage/enemy definitions. Bookwormy Guy responds via stable query contracts, ensuring all run parameters are sourced from one immutable configuration domain.

5. **Enter the orchestrated frame loop.** Yawgmoth executes the requestAnimationFrame loop, computes `deltaTime`, collects input state, and updates module order deterministically. This is the core heartbeat where frontend rendering and backend state transitions remain synchronized through event-driven communication.

6. **Update player domain and publish state changes.** Character Trafficker processes movement, health, weapon progression, and collection-range checks, then emits player state events. These events become the canonical communication mechanism used by Yawgmoth and Leonardo Da Vinci to reflect player outcomes consistently.

7. **Spawn and advance enemy domain behavior.** Enemy Controller applies level-config-driven spawn logic, enemy movement patterns, and attack triggers, then emits enemy lifecycle and attack events. This creates the primary gameplay pressure and ensures enemy complexity remains isolated behind module-level interfaces.

8. **Resolve collisions and route consequences.** Yawgmoth’s collision manager checks interactions (player/enemy/bullets/shards/weapons), emits collision outcomes, and routes domain responses. Character Trafficker and Enemy Controller update damage, death, drops, and progression, preserving strict ownership boundaries for state mutation.

9. **Render world and HUD from module events.** Leonardo Da Vinci consumes render requests and object updates to draw background, entities, effects, and UI overlays in a defined order. Users see immediate visual feedback while underlying domain transitions remain module-driven and contract-safe.

10. **Complete level and transition safely.** On shard/goal completion, Yawgmoth coordinates `level:complete` and potential stage transition events, Readme Guy handles transition UI state, and Bookwormy Guy supplies next-level data. This validates the full end-to-end value path of play, progress, and continuation.

---

## Secondary paths (high-value supporting experiences)

### Secondary Flow A: Pause, inspect, and resume without corrupting state

1. **Pause request through sanctioned UI/input channels.** User triggers pause via Readme Guy or Yawgmoth input handling; Yawgmoth transitions state to `paused` and broadcasts pause events so all modules stop mutable update work while retaining deterministic, resumable state.

2. **Show pause and maintain visual continuity.** Readme Guy exposes pause overlay while Leonardo Da Vinci keeps rendering stable paused visuals. Domain modules avoid progression changes, preventing hidden timers or spawns from drifting during debug or user interruption windows.

3. **Resume and continue same run context.** Resume transitions are routed through Yawgmoth state machine, restoring frame updates and domain progression in the same run. Telemetry System marks pause/resume boundaries so debugging and performance analysis can separate active and idle intervals.

### Secondary Flow B: Player damage/death to game-over and restart

1. **Apply combat damage from collision outcomes.** Collision manager routes damage events to Character Trafficker and Enemy Controller owners. Character Trafficker enforces health transitions and emits `player:damaged` / `player:death` events with authoritative values and context for downstream modules.

2. **Transition to terminal run state.** Yawgmoth consumes `player:death` and transitions from `playing` to `gameOver`. Readme Guy displays game-over UI and restart action, while Leonardo Da Vinci renders terminal overlays and final HUD context for end-of-run clarity.

3. **Restart into a clean run envelope.** Restart event routes through Readme Guy and Yawgmoth, reinitializing run-scoped domain objects and counters with Bookwormy Guy configuration. Telemetry System marks run boundary so diagnostics can compare failed run versus fresh restart.

### Tertiary Flow: Telemetry-led debugging of a gameplay issue

1. **Enable observability and reproduce path.** Developer enables telemetry controls and reproduces issue during a run. Telemetry System captures event, method, query, and state logs across module boundaries so the observed symptom can be traced back to the responsible contract edge.

2. **Filter by modules involved in failing path.** Using module-aware telemetry viewer, developer narrows logs to Character Trafficker, Enemy Controller, Yawgmoth, and Leonardo Da Vinci for that timeframe/run. This removes noise and exposes ordering, missing events, or invalid payload transitions.

3. **Export and share diagnostic context.** Developer exports filtered logs and snapshots for AI/human analysis. Because entries align with ubiquitous module names and contract events, debugging conversations can map directly to architecture ownership without requiring ad hoc reverse engineering.

---

## Parts catalog (front-end components and back-end modules)

The top half of this document defines flows. This section defines architecture parts and their core contracts.

## A) Front-end components

### A1. Start/Tutorial Screen (Readme Guy + Leonardo Da Vinci)
- **Purpose**: onboarding, controls explanation, initial call to action.
- **Owned by**: Readme Guy (state and actions), Leonardo Da Vinci (render/UI output).
- **Key interactions**:
  - Readme Guy emits `game:start`.
  - Yawgmoth transitions game state.
  - Telemetry records UI-to-state transition events.

### A2. In-game HUD (Leonardo Da Vinci driven from domain state)
- **Purpose**: health, score/shard/progression, weapon, level indicators.
- **Owned by**: Leonardo Da Vinci rendering; state supplied by Character Trafficker / Yawgmoth progression events.
- **Key interactions**:
  - Receives `drawUI(uiData)` requests.
  - Reflects state transitions from module events, not direct mutation.

### A3. Pause and Game Over Screens (Readme Guy + Leonardo Da Vinci)
- **Purpose**: lifecycle overlays for interruption and terminal outcomes.
- **Owned by**: Readme Guy state transitions; Leonardo Da Vinci visual rendering.
- **Key interactions**:
  - `game:pause`, `game:resume`, `game:over`, `game:restart`.
  - Yawgmoth state machine is authoritative source.

### A4. Telemetry Viewer / Debug Overlay (Telemetry System UI)
- **Purpose**: human-visible module communication diagnostics.
- **Owned by**: Telemetry System viewer subsystem.
- **Key interactions**:
  - module/type/time filtering
  - export JSON logs
  - interaction graph/performance dashboards

---

## B) Back-end/domain modules and contracts

### B1. Yawgmoth (Orchestrator)
- **Role**: event bus hub, frame loop coordinator, state machine owner, collision coordinator.
- **Primary contract methods**:
  - `start()`, `stop()`, `pause()`, `resume()`
  - `registerModule(name, module)`, `getModule(name)`, `initializeModules()`
  - `on(event, handler)`, `off(event, handler)`, `emit(event, data)`
  - `getGameState()`, `setGameState(state)`, `transitionState(from, to)`
  - `checkCollisions()`, `registerCollider(...)`, `unregisterCollider(...)`
- **Primary model objects**:
  - game state enum
  - input state snapshot
  - collider registry
  - frame timing metadata

### B2. Character Trafficker (Player domain)
- **Role**: player movement, health, leveling, upgrades, collection interactions, weapon progression.
- **Primary contract methods**:
  - `getPlayer()`, `getHealth()`, `getLevel()`, `getStats()`, `getPosition()`, `getCollectionRange()`
  - `update(deltaTime, inputState)`, `takeDamage(amount)`, `heal(amount)`
  - `levelUp()`, `applyStatBoost(type, value)`, `collectWeapon(weaponType)`, `upgradeWeapon()`
- **Primary model objects**:
  - player entity
  - health state
  - stat multipliers
  - weapon state and collection range metadata

### B3. Enemy Controller (Enemy domain)
- **Role**: spawning, movement patterns, attacks, enemy lifecycle, drops.
- **Primary contract methods**:
  - `getEnemies()`, `getEnemyCount()`, `getEnemyById(id)`
  - `update(deltaTime, playerPosition)`, `spawnEnemy(type, x, y)`, `damageEnemy(...)`, `removeEnemy(...)`
  - `setLevelConfig(levelConfig)`, `pauseSpawning()`, `resumeSpawning()`
- **Primary model objects**:
  - active enemy registry
  - spawn timer/rate state
  - movement/attack pattern metadata
  - drop metadata

### B4. Readme Guy (Pre-game + screen-state domain)
- **Role**: start flow, tutorial display, game initialization choreography, overlay transitions.
- **Primary contract methods**:
  - `getCurrentScreen()`, `isGameStarted()`
  - `showStartScreen()`, `hideStartScreen()`, `showTutorial()`, `hideTutorial()`
  - `startGame()`, `pauseGame()`, `resumeGame()`, `gameOver(finalScore)`, `showVictory()`, `restartGame()`
- **Primary model objects**:
  - screen-state model
  - tutorial content model
  - initialization lifecycle metadata

### B5. Leonardo Da Vinci (Renderer domain)
- **Role**: all drawing and render ordering for background, objects, UI, effects.
- **Primary contract methods**:
  - `getCanvas()`, `getContext()`, `getWidth()`, `getHeight()`, `resize(...)`
  - `renderFrame(gameState)`, `clearCanvas()`, `drawBackground(stageConfig)`, `drawObject(...)`, `drawUI(...)`, `drawEffect(...)`
  - `registerObject(id, type, data)`, `unregisterObject(id)`, `updateObject(id, data)`
- **Primary model objects**:
  - render queue/registry
  - UI draw model
  - effect render descriptors

### B6. Bookwormy Guy (Data/config domain)
- **Role**: single source of truth for enemy, player, weapon, level, stage, visual, audio, and constants.
- **Primary contract methods**:
  - Enemy: `getEnemyType(...)`, `getEnemyTypes()`, `getMovementPattern(...)`, `getAttackPattern(...)`
  - Player: `getPlayerBaseStats()`, `getUpgradeDefinitions()`
  - Weapon: `getWeapon(...)`, `getWeaponTypes()`, `getWeaponVisualData(...)`
  - Progression: `getLevelConfig(...)`, `getStageConfig(...)`, `getBossConfig(...)`
  - Visual/audio/config: `getColorPalette(...)`, `getParticleEffect(...)`, `getAnimation(...)`, `getSoundEffect(...)`, `getMusicTrack(...)`, `getGameConfig()`, `getConstant(name)`
  - Runtime updates: `updateLevelConfig(...)`, `updateEnemyType(...)`
- **Primary model objects**:
  - enemy definitions
  - weapon definitions
  - level/stage configs
  - visuals/audio/config constants

### B7. Telemetry System (Observability domain)
- **Role**: records method/event/query/state/performance/error trails across module boundaries.
- **Primary contract methods**:
  - `logEvent(...)`, `logMethodCall(...)`, `logDataQuery(...)`, `logStateChange(...)`, `logError(...)`
  - `startTimer(...)`, `endTimer(...)`, `getMetrics()`
  - `saveLogs()`, `loadLogs(sessionId)`, `exportLogs(format)`, `clearLogs()`
  - `getLogStream(filter)`, `getLogs(filter)`, `getInteractionGraph()`, `getModuleStats(moduleName)`
  - `setLogLevel(level)`, `enableModule(moduleName)`, `disableModule(moduleName)`, `setMaxLogSize(size)`
- **Primary model objects**:
  - log entry schema
  - session/run metadata
  - module interaction graph
  - performance metrics

---

## C) Environmental harnesses (cross-cutting plumbing)

These are shared infrastructure concerns and are not core business modules:

- Event bus runtime harness (inside Yawgmoth).
- Animation/frame timing harness (`requestAnimationFrame`, delta calculation).
- Browser storage harness (IndexedDB/localStorage for telemetry and settings).
- Audio context/browser capability harness.
- Input capture harness (keyboard/mouse state collection).

They should remain behind module interfaces and not be used as direct side channels between business modules.

---

## D) Contract discipline rules (must hold across all flows)

1. No direct Character Trafficker ↔ Enemy Controller calls.  
2. No direct domain mutation from Leonardo Da Vinci.  
3. All state transitions route through Yawgmoth.  
4. All config definitions originate in Bookwormy Guy.  
5. All module interactions are loggable by Telemetry System.  
6. UI behavior should be explainable as Readme Guy + Leonardo Da Vinci reactions to domain events.
