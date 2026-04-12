# ui.character-trafficker — Factory Tour Module Guide

## Mechanism story

Welcome to the first major hall in this architecture factory tour: **ui.character-trafficker**. If this game were a production plant, Character Trafficker would be the station where raw human intention is turned into immediate, visible agency. Every key press, every directional adjustment, every moment where the player decides to switch from pulse fire to spread fire — all of it passes through this station before the rest of the plant can do useful work.

Walk into this hall and imagine three conveyor lines moving in parallel:

1. **Motion conveyor** — transforms control input into position updates.
2. **Survival conveyor** — transforms collisions and effects into health changes and outcomes.
3. **Weapon conveyor** — transforms loadout state into actual firing behavior and tactical posture.

The first thing to understand is that this module is not merely “the player object.” It is the **operational translator** between human intent and the game’s simulation economy. That means it owns volatile state that changes every frame (position, active weapon index, cooldown timers) and semi-persistent session state that changes occasionally but carries long-term consequences inside a run (upgrade multipliers, weapon level, health caps). In factory terms, it manages both **high-frequency motor control** and **low-frequency calibration settings**.

The run begins when the orchestrator starts gameplay and initializes a player instance. Character Trafficker loads baseline specs from backend.bookwormy-guy (base speed, base health, max health), then applies local runtime modifiers. This is important: the module does not invent the product catalog. It reads catalog truth from backend.bookwormy-guy, then applies dynamic conditions. If someone asks, “Why is the player this fast right now?” the answer must be decomposable into base spec + upgrade multipliers + temporary effects.

During active play, the module is entered continuously by update ticks. Each tick consumes current input state and performs bounded transforms:

- If left/right/up/down keys are active, delta transforms are applied.
- Boundaries are enforced to ensure the actor remains in legal screen space.
- Weapon switching requests (triggered edge-wise on key events) remap current weapon state to backend weapon definitions.
- Fire and special-fire requests are evaluated against cooldown and fire rate constraints.

From there, Character Trafficker emits artifacts into the rest of the plant:

- Projectile creation requests (through object construction or event contract in future module split).
- State changes for HUD and diagnostics.
- Health changes based on collisions and power-up effects.

Notice the pattern: this module should be deterministic for the same input stream and same module state. That is a key debugging benefit. If an AI or human can replay input + state and get different outcomes, this station is leaking hidden dependencies.

Now walk to the weapon conveyor. It is a compact but sophisticated line. The UI slot labels (`pulse`, `laser`, `spread`, `homing`) are not always one-to-one with backend canonical names. Character Trafficker owns this translation map intentionally. It means UX-facing nomenclature can stay stable while backend data structures evolve. The line stages are:

1. Resolve UI weapon key.
2. Map to backend canonical weapon definition key.
3. Query backend.bookwormy-guy for current level stats.
4. Apply derived local fields (`fireRate`, `weaponDamage`, projectile count, visual bullet style).
5. Emit a weapon-switch event and update firing behavior.

If this mapping is wrong, players feel it immediately: wrong projectile patterns, wrong cadence, wrong expectation from HUD. So this conveyor is both tactical and trust-critical.

Now move to the survival conveyor. Damage and healing are deliberately not equivalent operations in debugging semantics, even if both mutate `health`. Damage events often correlate with collision and threat modeling; healing events often correlate with reward and progression. Character Trafficker should therefore log and expose them as distinct transitions, each with trigger context. “Health changed” is not enough. We need “health changed because bullet collision,” “health changed because power-up,” or “health changed because upgrade recalculated max health.”

Finally, the station includes **special weapon logic**, which acts like a burst-mode machine. It is cooldown-gated, high impact, and often invoked under stress. In production incidents, these are classic points where race-like timing bugs appear (“I pressed X and nothing happened” or “I got two bursts from one key hold”). The mechanism should remain edge-safe and explainable with event timelines.

In this factory, ui.character-trafficker is where the player experiences “the game feels responsive” or “the game feels broken.” If this station stutters, the whole facility seems unreliable regardless of how correct downstream systems are.

## Why this is tricky

Character Trafficker is tricky because it sits at the intersection of **real-time cadence**, **stateful progression**, and **cross-module dependency**. Several constraints overlap:

1. **Frame-rate sensitivity**  
Movement and cooldown systems run in delta time. Any dt misuse creates drift: too fast on some machines, sluggish on others. This is not a static bug; it is environment-sensitive and can evade basic testing.

2. **Mixed-frequency state**  
Position updates happen constantly; weapon upgrades happen occasionally; max health changes rarely. Bugs occur when these frequencies are blended without discipline. Example: recomputing expensive weapon state every frame creates noise and potential inconsistency; never recomputing after weapon switch creates stale behavior.

3. **Translation boundaries**  
The UI-to-backend weapon map is an explicit boundary. If mapping contracts drift silently, player expectations and backend data diverge. This class of bug looks like “wrong weapon feel” instead of obvious crashes.

4. **Input edge vs level semantics**  
Some actions should be edge-triggered (weapon switch), others continuous while held (movement, fire). Confusing these semantics creates repeated toggles or dropped intent, especially around keyboard repeat behavior.

5. **Health as coupled state**  
Health is tied to max health, upgrades, UI display, and game-over transitions. A simple mutation in one path can violate assumptions elsewhere. Example: health clamp logic must be robust after max-health increases and damage bursts.

6. **Special ability timing windows**  
Cooldown-gated burst logic is vulnerable to stale timestamp checks and input repeats. Because it is used in high-pressure moments, even rare timing bugs get noticed and reported quickly.

7. **Visibility noise risk**  
If this module logs every micro-motion event without sampling, telemetry floods and becomes useless. If it logs too little, root cause analysis fails. It needs selective, semantically meaningful signals.

## Signals to watch

For ui.character-trafficker, these are the high-value telemetry and inspection signals:

- `player_created`  
  Confirms initialization path, baseline health, and spawn coordinates.

- `state:Player.health` transitions  
  Required for both damage and heal paths. Should include trigger labels.

- `weapon_switch`  
  Confirms slot key, mapped backend weapon key, and weapon level at switch time.

- `player_shot`  
  Includes active weapon type, projectile count, and scene bullet count snapshot.

- `special_weapon_used`  
  Includes missile count and cooldown reset.

- `state:Player.weaponLevel`  
  Confirms progression through upgrades and power-up effects.

- `state:Player.upgrade.<type>`  
  Tracks speed/fire-rate/damage/health multipliers over session.

- Object inspector snapshot (`player`)  
  Must include position, health, max health, current weapon, weapon level, cooldown, and upgrades.

Watch these together, not in isolation. A good debug workflow is:
1) verify initialization,
2) verify weapon mapping,
3) verify fire events and bullet counts,
4) verify health transitions with triggers.

## Healthy sequence example

Scenario: user starts game, switches to spread shot, fires, takes damage, collects a health power-up, and uses special weapon.

Expected sequence (abbreviated):

1. `player_created` (x,y,health=100)
2. `state:Game.gameState start -> playing`
3. `weapon_switch` (slot=3, weaponKey=spread, mappedWeapon=shotgun)
4. `player_shot` (weaponType=spread, projectiles=5 or mapped count)
5. `state:Player.health 100 -> 85` (trigger=takeDamage)
6. `powerup_collected` (type=health)
7. `powerup_apply_start` / `powerup_apply_complete`
8. `state:Player.health 85 -> 100` (trigger=heal or apply)
9. `special_weapon_used` (missiles=5, cooldown set)

Interpretation:
- If all events appear in order and values are plausible, the station is healthy.
- Minor timing variation is normal; missing transitions are not.

## Failure cues and likely causes

1. **Weapon switched in UI but firing pattern unchanged**  
Likely causes:
- mapping mismatch between UI key and backend key,
- `updateWeaponStats` not called on switch,
- stale cached weapon data path.

2. **Player fires too quickly or too slowly**  
Likely causes:
- fire rate not recalculated after upgrades,
- dt and timestamp mismatch,
- incorrect unit assumptions (ms vs seconds).

3. **Health bar and actual health diverge**  
Likely causes:
- state mutation without UI update call,
- clamp logic missing when max health changes,
- multiple collision handlers applying duplicate transitions.

4. **Special weapon sometimes fails to trigger**  
Likely causes:
- cooldown comparison off by sign/unit,
- repeated keydown handling consuming state unexpectedly,
- key events blocked/focused in overlay contexts.

5. **Telemetry flood from player movement**  
Likely causes:
- logging every frame-level position without sampling,
- debug level set too low threshold for high-frequency events.

6. **Unexpected game-over despite visible healing**  
Likely causes:
- race between damage and heal processing order in same frame,
- negative health clamp performed before heal path resolution,
- latent duplicated collision processing.

When diagnosing this module, always answer these in sequence:
1) Was player state initialized correctly?
2) Did control input map to expected action type (edge vs continuous)?
3) Did state transitions appear with expected triggers?
4) Did downstream artifacts (bullets, HUD updates, game-over transitions) match those transitions?

That sequence gives you the shortest route through the hall without getting lost in incidental noise.

