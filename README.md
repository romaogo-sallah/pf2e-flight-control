# PF2e Flight Control

PF2e Flight Control is a Foundry VTT V14 module that renders a deterministic, route-simulated flight fan on square 5-foot grids. It does not depend on PF2e HUD and provides an independent fallback panel.

## Installation

1. In Foundry's **Add-on Modules** tab, choose **Install Module**.
2. Paste this manifest URL:
   `https://github.com/romaogo-sallah/pf2e-flight-control/releases/latest/download/module.json`
3. Install and enable **PF2e Flight Control** in a world.
4. Select a player-owned token or GM-controlled NPC, then use **Start Fly movement** in the control panel.

Alternatively, extract the release ZIP contents into `Data/modules/pf2e-flight-control` so `module.json` is directly inside that folder.

## Controls

- Start and exit a Fly movement budget without spending an action automatically.
- Change selected speed and target altitude in 5-foot increments.
- Hover a reachable arrow to inspect the route, cost, elevation, final heading and remaining budget.
- Click an arrow to move along the previewed route.
- Choose the flight course in the panel before starting a new budget; the token artwork is not rotated.
- Reverse 180 degrees, hover, land and undo are presented as separate controls.

## Verified compatibility

- Target: Foundry VTT V14.
- Local data observed: Foundry core 14.369, PF2e 8.7.1, PF2e HUD 2.57.1.
- Manifest baseline: Foundry 14.361 minimum / 14.370 verified, PF2e 8.7.1, PF2e HUD 2.57.1.
- Grid: square grids with feet as units.
- Integration: no required dependency on PF2e HUD.
- Runtime placement and interaction still require an active Foundry session for verification.
- Version 0.1.1 fixes starting and rendering the movement fan for the selected token.
- Version 0.1.2 adds a flight-course selector, dark-green reachable-cell tint and higher-contrast arrows.
- Version 0.1.3 rotates route arrows by the fan course plus their relative turns, adds a current-heading marker on the token, and allows manual course changes with the provisional cost above.
- Version 0.1.4 uses a rotated `⇧` glyph and verifies that reachable fan geometry rotates with the selected course.

## Experimental provisional policies

These defaults are not claims of PF2e RAW and require owner review:

| Policy | MVP default |
|---|---|
| New Fly budget | Uses selected speed, clamped to the actor's supported max fly speed |
| Mid-Fly speed change | Remaining = new speed minus already spent; never refunds spent movement |
| New Fly parity | Resets diagonal parity |
| Reverse 180 | Costs one Maneuver in Flight allowance; simple Master DC 30 override |
| Manual course change | Free before movement or after Hover; mid-Fly changes up to 90° cost one Maneuver in Flight allowance and reset turn-distance accumulation |
| Hover | Zero-movement Fly action; ends active budget; does not consume maneuver allowance |
| Landing | GM-confirmed elevation; no assumed terrain surface or pure-vertical route |
| Undo | Restores only the local prior committed route state |
| Elevation | 5-foot increments toward the target before horizontal continuation |

The module does not automate reactions, fall consequences, airborne maintenance or native action-tracking. When PF2e APIs cannot prove an interaction, it defers to GM adjudication.

## API

The pure engine is exported from `scripts/core/flight-fan.mjs`:

- `generateFlightFan(options)`
- `turnDistanceForSpeed(speed)`
- `turnOptionsForSpeed(speed)`
- `DIRECTIONS`

`generateFlightFan` accepts `x`, `y`, `heading`, `currentSpeed`, `remainingMovement`, `distanceSinceTurn`, `diagonalParity`, `gridDistance`, `elevation`, `targetElevation` and an optional `validateStep` callback.

## Tests

```powershell
npm test
npm run build
```

The tests cover the approved v0.3 regression counts, invalid input, route cost/adjacency and state transitions. A real Foundry session is still required to verify PIXI placement, token movement transactions, wall behavior, PF2e actor APIs and HUD interoperability.
