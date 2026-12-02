import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlightState, changeSelectedSpeed, startFlyBudget } from '../scripts/core/flight-state.mjs';
import { getMaxFlySpeed } from '../scripts/core/flight-policy.mjs';

test('new Fly budget resets parity and budget', () => {
  const state = { active: false, stopped: false, elevation: 30, selectedSpeed: 45,
    remainingMovement: 10, spentThisFly: 35, heading: 2, targetElevation: 30,
    distanceSinceTurn: 5, diagonalParity: 1, turnSide: 0,
    maneuverAllowance: 2, maneuverAllowanceUsed: 1 };
  const next = startFlyBudget(state, 60);
  assert.equal(next.remainingMovement, 45);
  assert.equal(next.diagonalParity, 0);
  assert.equal(next.maneuverAllowanceUsed, 0);
  assert.equal(next.maneuverAllowance, 2);
  assert.equal(next.distanceSinceTurn, 5);
});

test('speed increase/decrease never refunds spent movement', () => {
  const state = { ...createFlightState(null, 60), active: true, spentThisFly: 20,
    remainingMovement: 25, selectedSpeed: 45 };
  const faster = changeSelectedSpeed(state, 60, 60);
  assert.equal(faster.remainingMovement, 40);
  const slower = changeSelectedSpeed(faster, 15, 60);
  assert.equal(slower.selectedSpeed, 20);
  assert.equal(slower.remainingMovement, 0);
});

test('max speed uses calculated fly speed and never falls back to land speed', () => {
  assert.equal(getMaxFlySpeed({
    system: {
      attributes: { speed: { value: 30 } },
      movement: {
        speeds: {
          land: { value: 30 },
          fly: { value: 45, base: 35 }
        }
      }
    }
  }), 45);
  assert.equal(getMaxFlySpeed({
    system: { movement: { speeds: { land: { value: 30 } } } }
  }), 0);
});

test('restored flight budgets are clamped to the selected token fly speed', () => {
  const token = {
    document: {
      getFlag: () => ({
        active: true,
        stopped: false,
        elevation: 10,
        selectedSpeed: 45,
        remainingMovement: 35,
        spentThisFly: 10,
        heading: 2,
        targetElevation: 10,
        distanceSinceTurn: 5,
        diagonalParity: 0
      })
    }
  };
  const state = createFlightState(token, 25);

  assert.equal(state.selectedSpeed, 25);
  assert.equal(state.remainingMovement, 15);
});
