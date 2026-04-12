# AI-to-Human Visibility Factory Tour Index

This folder contains the deep, module-by-module "factory tour" documentation requested by the AI Modularization Standard and your planning direction.

## Why this folder exists

Your standard in `planning/AI-Modularization-Standard.md` makes a strong point: documentation is only operationally useful if it explains mechanism, not just names. This folder is designed to do exactly that. Each module file is written as a guided tour through runtime behavior, with explicit debugging interpretation.

## Source naming alignment

Module names are taken directly from the modular architecture plan in:

- `planning/04_v3.0_modular_architecture.md`

And normalized into the required UI/backend prefix form from:

- `planning/AI-Modularization-Standard.md`

### Included module tours

- `backend.yawgmoth.md`
- `backend.character-trafficker.md`
- `backend.enemy-controller.md`
- `ui.readme-guy.md`
- `ui.leonardo-da-vinci.md`
- `backend.bookwormy-guy.md`
- `backend.telemetry-system.md`

## Required section shape

Every module document includes:

1. Mechanism story  
2. Why this is tricky  
3. Signals to watch  
4. Healthy sequence example  
5. Failure cues and likely causes  

## How to use this in practice

1. Start with a flow breakage symptom from the critical or secondary path.
2. Open the most likely module tour.
3. Compare actual runtime evidence against the "healthy sequence."
4. Use "failure cues and likely causes" to narrow root-cause candidates.
5. Move to adjacent module tours only when boundary handoff evidence requires it.

This makes debugging a guided walk through the factory floor, not a random grep expedition.
