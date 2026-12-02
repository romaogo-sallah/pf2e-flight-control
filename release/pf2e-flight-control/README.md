# PF2e Flight Control

PF2e Flight Control is a Foundry VTT V14 module that renders a deterministic, route-simulated flight fan on square 5-foot grids. It does not depend on PF2e HUD and provides an independent fallback panel.

## Installation

1. Extract `pf2e-flight-control.zip` into the Foundry `Data/modules` directory.
2. The installed folder must be named `pf2e-flight-control`.
3. Enable **PF2e Flight Control** in a world.
4. Select a player-owned token or GM-controlled NPC, then use **Start Fly movement** in the control panel.

For a private repository, use the local zip. Add a release manifest/download only after a matching published GitHub release exists.

## Controls

- Start and exit a Fly movement budget without spending an action automatically.
- Change selected speed and target altitude in 5-foot increments.
- Hover a reachable arrow to inspect the route, cost, elevation, final heading and remaining budget.
- Click an arrow to move along the previewed route.
- Reverse 180 degrees, hover, land and undo are presented as separate controls.

## Verified compatibility

- Target: Foundry VTT V14.
- Local data observed: Foundry core 14.369, PF2e 8.7.1, PF2e HUD 2.57.1.
- Manifest baseline: Foundry 14.361 minimum / 14.370 verified, PF2e 8.7.1, PF2e HUD 2.57.1.
- Grid: square grids with feet as units.
- Integration: no required dependency on PF2e HUD.
- Runtime placement and interaction still require an active Foundry session for verification.

## Experimental provisional policies

These defaults are not claims of PF2e RAW and require owner review:

| Policy | MVP default |
|---|---|
| New Fly budget | Uses selected speed, clamped to the actor's supported max fly speed |
| Mid-Fly speed change | Remaining = new speed minus already spent; never refunds spent movement |
| New Fly parity | Resets diagonal parity |
| Reverse 180 | Costs one Maneuver in Flight allowance; simple Master DC 30 override |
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
