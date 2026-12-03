# PF2e Flight Control

PF2e Flight Control is a Foundry VTT V14 module that renders a deterministic, route-simulated flight fan on square 5-foot grids. It does not depend on PF2e HUD and provides an independent fallback panel.

## Installation

1. In Foundry's **Add-on Modules** tab, choose **Install Module**.
2. Paste this manifest URL:
   `https://github.com/romaogo-sallah/pf2e-flight-control/releases/latest/download/module.json`
3. Install and enable **PF2e Flight Control** in a world.
4. Select a player-owned token or GM-controlled NPC, then click **Flight Control** in the Token Controls toolbar to open its panel.

Alternatively, extract the release ZIP contents into `Data/modules/pf2e-flight-control` so `module.json` is directly inside that folder.

## Controls

- Start a Fly movement budget without spending an action automatically; Hover ends the active budget.
- Flight controls are available only when the token has a fly speed and its current movement mode is Fly.
- Drag the title bar to move the panel; its position is saved per client and restored after restarting Foundry. Minimize or close it and reopen it from Token Controls.
- Change selected speed and target altitude in 5-foot increments.
- Hover a reachable arrow to inspect the route, cost, elevation, final heading and remaining budget.
- Left-click an arrow to move along the previewed route.
- Choose the flight course in the panel before starting a new budget; the token artwork is not rotated.
- Reverse 180 degrees, hover, fall and undo are presented as separate controls.
- Fall lets you select any lower Level surface, then offers Acrobatics or Reflex for the PF2e Arrest a Fall check.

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
- Version 0.1.5 aligns engine east/south coordinates with Foundry's column/row offsets, refreshes the fan from committed token positions, and draws the current-heading marker above the token and fan cells.
- Version 0.1.6 derives the speed cap from the selected actor's calculated fly speed and confirms route movement with a left-click on an arrow.
- Version 0.1.7 adds a movable, minimizable and closable flight panel with a Token Controls reopen button, and synchronizes elevation steps with GALC auto-level changes.
- Version 0.1.8 resets maneuver usage when a new Fly budget starts and remembers the panel position per client across Foundry restarts.
- Version 0.1.9 places the route preview tooltip beside the mouse pointer and keeps it within the viewport.
- Version 0.1.10 hides the route preview tooltip immediately when movement is confirmed.
- Version 0.1.11 keeps the flight fan active after a 180-degree maneuver without spending movement, and makes each route square clickable across its full area.
- Version 0.1.12 makes the blue heading marker pass clicks through to the token and hides it while the Flight Control panel is closed.
- Version 0.1.13 makes Undo restore the token's position and elevation before the last committed move.
- Version 0.1.14 retains up to five committed moves in the Undo history.
- Version 0.1.15 only enables Flight Control for tokens with a calculated fly speed.
- Version 0.1.16 requires Fly to be the token's current movement mode and reacts when that selection changes.
- Version 0.1.17 checks each simulated flight step against Foundry walls and stops routes at blocked edges.
- Version 0.1.18 replaces Land and Exit with Fall, which moves to the nearest lower surface and applies PF2e fall damage.
- Version 0.1.19 syncs current altitude with manual token elevation changes, allows selecting a lower landing Level, prompts for Arrest a Fall, and applies prone when fall damage reduces the actor's durability.
- Version 0.1.20 explicitly uses Foundry's movement collision mode for each simulated step.
- Version 0.1.21 checks scene wall elevations and ranges directly, including walls assigned to a different Level.
- Version 0.1.22 checks fan squares at the target altitude and separately validates climb/descent segments against walls and surfaces.
- Version 0.1.23 honors explicit wall-height bottom and top ranges used by Levels 7.
- Version 0.1.24 avoids 2D collision false positives when 3D scene wall data is available.

## GALC compatibility

When Global Auto Level Change (GALC) is active and auto-level changes are enabled for the scene, flight routes wait for GALC to finish changing a token's level before committing the next elevation step. GALC's scene behavior, level groups and inclusion settings are respected. If GALC does not complete an expected level change, the remaining route stops and Foundry reports the issue rather than leaving the flight state silently out of sync.

## Experimental provisional policies

These defaults are not claims of PF2e RAW and require owner review:

| Policy | MVP default |
|---|---|
| New Fly budget | Uses selected speed, clamped to the actor's supported max fly speed; resets the used maneuver count |
| Mid-Fly speed change | Remaining = new speed minus already spent; never refunds spent movement |
| New Fly parity | Resets diagonal parity |
| Reverse 180 | Costs one Maneuver in Flight allowance; simple Master DC 30 override |
| Manual course change | Free before movement or after Hover; mid-Fly changes up to 90° cost one Maneuver in Flight allowance and reset turn-distance accumulation |
| Hover | Zero-movement Fly action; ends active budget; does not consume maneuver allowance |
| Falling | Offers lower scene Level surfaces from nearest to farthest; scenes without Levels use elevation 0 as ground |
| Undo | Restores the token's prior position and local flight state; keeps up to five committed routes |
| Elevation | 5-foot increments toward the target before horizontal continuation |

Fall distance reductions from Cat Fall, equipped Daredevil Boots and gliding membranes are applied before halving and rounding down; independent reductions stack, while Daredevil Boots improve Cat Fall's proficiency benefit. PF2e's native Arrest a Fall action rolls Acrobatics or Reflex against the usual DC 15; success prevents fall damage. PF2e's native damage application handles fall-damage immunities, resistances and weaknesses. Falling damage that reduces HP, stamina or temporary HP also applies prone. The module does not automate airborne maintenance or native action-tracking.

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
