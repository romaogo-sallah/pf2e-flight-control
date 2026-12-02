import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlightState, changeSelectedSpeed, startFlyBudget } from '../scripts/core/flight-state.mjs';

test('new Fly budget resets parity and budget', () => {
  const state = { active: false, stopped: false, elevation: 30, selectedSpeed: 45,
    remainingMovement: 10, spentThisFly: 35, heading: 2, targetElevation: 30,
    distanceSinceTurn: 5, diagonalParity: 1, turnSide: 0, maneuverAllowanceUsed: 0 };
  const next = startFlyBudget(state, 60);
  assert.equal(next.remainingMovement, 45);
  assert.equal(next.diagonalParity, 0);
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
