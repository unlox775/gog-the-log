# Flows and Parts for Tyrian Reborn

## Purpose

This document defines the most valuable user flows and the system parts involved in each flow. It creates a shared vocabulary for current implementation and future refactors, so product decisions, coding changes, and testing all refer to the same names.

## Scope

This analysis covers the running web game in `docs/index.html` and `docs/game.js`, plus supporting modules in `docs/modules`. It reflects the present architecture, which is mostly monolithic with targeted modular support for data and observability.

## Ubiquitous Language

- User Session: One browser load of the game until close or refresh.
- Gameplay Session: A single play run from Start Game until Game Over or restart.
- Frontend Component: A visible UI region or screen in the browser.
- Backend Module: Logic and state that can be reasoned about independently from UI.
- Domain Object: Player, Enemy, Bullet, PowerUp, Particle, Level Config, Weapon Config.
- Environmental Harness: Cross-cutting systems such as telemetry, audio context, and config store wrappers.

## Primary Critical Flow

1. **Enter and orient on the start experience.**  
The user opens the app and sees the start overlay, controls summary, HUD shell, and canvas container. Frontend components are `#startScreen`, `#hud`, and `#gameCanvas`. Backend activity initializes `Game`, `BookwormyGuy`, telemetry, cache proxy, and the first `Player` object.

2. **Begin gameplay from the start gate.**  
The user clicks Start Game or presses Space. The start overlay hides and game state transitions to playing. Frontend emphasizes HUD and live canvas scene. Backend resets arrays for bullets, enemies, power-ups, particles, score, and level, then re-instantiates `Player` with wrapped data access.

3. **Navigate, shoot, and switch weapons in real time.**  
The user moves with directional controls, shoots with Space or Z, and switches weapon slots using number keys. Frontend remains canvas-focused with HUD weapon and health updates. Backend routes key events through `Game` to `Player`, then maps weapon slot to Bookwormy weapon definitions and firing behavior.

4. **Engage enemy waves and dynamic projectile exchanges.**  
Enemies spawn on timer and execute type-specific movement and attack logic while player bullets and enemy bullets traverse the scene. Frontend value comes from responsive visual feedback and readable combat state. Backend execution relies on `Enemy.update`, `Bullet.update`, spawn logic, and collision candidate generation.

5. **Resolve collisions, rewards, and damage consequences.**  
Collisions apply damage, trigger particles and sounds, remove entities, and sometimes spawn power-ups. Frontend shows explosion feedback and changing HUD values. Backend logic applies `takeDamage`, score increments, power-up creation and apply behavior, plus health checks that can terminate the run into Game Over.

6. **Progress through score-based level escalation.**  
As score crosses thresholds, level increments and difficulty ramps by reducing enemy spawn interval. Frontend signals progression mainly in HUD level and combat density. Backend compares score against `level * 1000`, updates level state, and maintains pacing pressure through spawn-rate adjustments.

7. **Fail, review outcome, and restart the loop.**  
When player health reaches zero, Game Over overlay appears with final score and restart action. Frontend transitions from active canvas combat to summary and replay prompt. Backend transitions game state, freezes updates, and allows full loop reset through `restartGame`, preserving the core value proposition.

## Secondary High-Value Flow

1. **Use tactical weapon management to match combat pressure.**  
The user cycles weapon slots during play to adapt to enemy density, movement style, and projectile patterns. Frontend changes the displayed weapon label and bullet visuals. Backend performs slot mapping, stat refresh from `BookwormyGuy.getWeapon`, and runtime behavior changes in `Player.shoot`.

2. **Collect power-ups and transform player capability.**  
The user intercepts dropped power-ups and gains upgrades in health, speed, damage, fire rate, shielding, or multi-upgrade effects. Frontend communicates improvement via moment-to-moment survivability and output. Backend applies type-and-tier multipliers in `PowerUp.apply`, mutating persistent run-state upgrades on `Player`.

3. **Trigger special weapon bursts as a tempo breaker.**  
The user presses X when cooldown allows to launch a burst of homing missiles, creating tactical relief during intense pressure. Frontend shows missile fan-out and impact effects. Backend validates cooldown in `Player.useSpecialWeapon`, spawns targeted homing bullets, and restarts cooldown timer.

## Tertiary Support Flows

1. **Pause and resume safely.**  
The user presses P to toggle pause state and pause overlay visibility. Frontend confirms paused status visually and can resume quickly. Backend toggles game state and blocks update progression while still allowing render calls, preserving visual continuity and user context.

2. **Toggle sound output with immediate feedback.**  
The user clicks the mute control to silence or re-enable procedural effects. Frontend icon state flips between speaker and muted symbols. Backend gates audio behavior via `audioEnabled`, changing whether `playSound` produces oscillator output.

3. **Inspect runtime behavior with the debug panel.**  
The user opens the bug icon panel, reviews logs and screenshots, pauses from the panel, exports logs, and clears history. Frontend presents panel controls, log stream, and image thumbnails. Backend uses telemetry subscriptions and periodic canvas capture to support diagnostics.

## Parts Catalog

### Frontend Components

#### App Shell
- Primary files: `docs/index.html`, `docs/styles.css`.
- Role: hosts canvas, HUD, and overlays.
- Main interactions: Start button, Restart button, Mute button, keyboard shortcuts.
- Main contract: must expose stable element ids consumed by `Game` setup and UI update methods.

#### Canvas Scene Surface
- Primary file: `docs/game.js` render loop.
- Role: draws gameplay world each frame.
- Main subregions: background, stars, player, enemies, bullets, power-ups, particles.
- Main contract: draws deterministic frame from current mutable game state without mutating unrelated state.

#### HUD Strip
- Primary nodes: `#healthFill`, `#scoreValue`, `#weaponType`, `#levelValue`.
- Role: continuous high-priority status display.
- Main contract: `Game.updateUI` owns writes and must keep health, score, level, and weapon synchronized with runtime objects.

#### Start Overlay
- Primary node: `#startScreen`.
- Role: entry funnel and control education.
- Main contract: visible in start state, hidden in play state, no gameplay updates until start trigger.

#### Pause Overlay
- Primary node: `#pauseScreen`.
- Role: communicate paused state and maintain user orientation.
- Main contract: toggled by `Game.togglePause` and debug panel pause mode.

#### Game Over Overlay
- Primary node: `#gameOverScreen`.
- Role: end-of-run summary and replay action.
- Main contract: must show final score and allow restart into clean gameplay state.

#### Debug Panel Overlay
- Primary file: `docs/modules/debug-panel.js`.
- Role: human-visible observability console in-app.
- Main contract: subscribe to telemetry, render logs and screenshots, export logs, and avoid hijacking gameplay controls.

### Backend Modules and Domain Services

#### Game Orchestrator
- Primary file: `docs/game.js`, class `Game`.
- Role: global state owner and game loop coordinator.
- Main objects owned: player, bullets, enemies, power-ups, particles, stars, game state.
- Main contract methods: `init`, `startGame`, `restartGame`, `togglePause`, `update`, `render`, `checkCollisions`, `updateUI`, `gameLoop`.

#### Player Domain Service
- Primary file: `docs/game.js`, class `Player`.
- Role: movement, firing logic, weapon switching, upgrades, survival state.
- Main contract methods: `updateWeaponStats`, `switchWeapon`, `update`, `shoot`, `findNearestEnemy`, `useSpecialWeapon`, `takeDamage`, `upgradeWeapon`, `upgradeShip`, `heal`, `render`.

#### Enemy Domain Service
- Primary file: `docs/game.js`, class `Enemy`.
- Role: enemy stat initialization, movement patterns, attack behavior, enemy rendering.
- Main contract methods: `update`, `shoot`, `takeDamage`, `render`, and type-specific draw helpers.

#### Projectile Domain Service
- Primary file: `docs/game.js`, class `Bullet`.
- Role: bullet stat configuration, movement, target tracking, and rendering.
- Main contract methods: `setupPlayerBullet`, `setupEnemyBullet`, `update`, `render`.

#### Power-Up Domain Service
- Primary file: `docs/game.js`, class `PowerUp`.
- Role: type and tier assignment, runtime buffs, and visual presentation.
- Main contract methods: `getRandomTier`, `setupPowerUp`, `update`, `apply`, `render`.

#### Particle Domain Service
- Primary file: `docs/game.js`, class `Particle`.
- Role: short-lived visual feedback for impacts and explosions.
- Main contract methods: `update`, `render`.

#### Data Store Module
- Primary files: `docs/modules/bookwormy-guy.js` and `docs/modules/bookwormy-guy/data/*`.
- Role: centralized game data for enemies, weapons, levels, stages, visuals, and constants.
- Main contract methods: `getEnemyType`, `getWeapon`, `getLevelConfig`, `getStageConfig`, `getGameConfig`, `getConstant`, plus update hooks.

#### Telemetry Module
- Primary file: `docs/modules/telemetry-system.js`.
- Role: session log recording and export.
- Main contract methods: `logCall`, `logEvent`, `logError`, `subscribe`, `getLogs`, `getFilteredLogs`, `clearLogs`, `exportLogs`, `setEnabled`.

#### Telemetry Wrapper Module
- Primary file: `docs/modules/telemetry-wrapper.js`.
- Role: proxy-based method-call interception and automatic call logging.
- Main contract: wraps service instances, preserving behavior while recording caller, target, method, data, and result.

### Environmental Harnesses

#### Audio Harness
- Primary location: `Game.createAudioContext` and `Game.playSound`.
- Role: low-level procedural sound effects.
- Main contract: robustly no-op when audio is unavailable or muted.

#### DOM Harness
- Primary location: `Game.setupEventListeners` and overlay controls.
- Role: user input wiring and UI state toggles.
- Main contract: maintain stable bindings to known element ids and key codes.

#### Data Access Cache Harness
- Primary location: `Game.createCachedDataStore`.
- Role: per-module memory cache around datastore calls.
- Main contract: preserve correctness while reducing repeated calls for immutable data.

## Architecture Notes

- The current implementation is hybrid: gameplay behavior is still centralized in `game.js`, while data and observability concerns are partly modularized.
- Placeholder v3 module files exist for Yawgmoth, Character Trafficker, Enemy Controller, Readme Guy, and Leonardo Da Vinci, but active runtime ownership remains in `game.js`.
- This document should be treated as source-of-truth naming for refactors and integration testing design.
