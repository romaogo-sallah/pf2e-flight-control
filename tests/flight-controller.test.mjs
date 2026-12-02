import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightController } from '../scripts/foundry/flight-controller.mjs';

test('starts and renders a fan for a player-owned Foundry token', () => {
  globalThis.game = { user: { isGM: false } };
  globalThis.CONST = {
    GRID_TYPES: { SQUARE: 1 },
    DOCUMENT_PERMISSION_LEVELS: { OWNER: 3 }
  };
  globalThis.canvas = {
    scene: { grid: { units: 'ft', distance: 5 } },
    grid: {
      type: 1,
      size: 100,
      getOffset: () => ({ i: 0, j: 0 })
    }
  };

  const token = {
    actor: {
      system: { attributes: { speed: { fly: { value: 60 } } } },
      testUserPermission: () => true
    },
    center: { x: 50, y: 50 },
    document: {
      elevation: 0,
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      setFlag: async () => {}
    }
  };
  let renderedFan = null;
  const controller = new FlightController({
    token,
    state: {
      active: false,
      elevation: 0,
      selectedSpeed: 60,
      remainingMovement: 60,
      spentThisFly: 0,
      heading: 2,
      targetElevation: 0,
      distanceSinceTurn: 0,
      diagonalParity: 0
    },
    overlay: {
      clear() {},
      render(fan) {
        renderedFan = fan;
      }
    }
  });

  controller.setHeading(0);
  const fan = controller.startNewFly();
  assert.equal(controller.state.active, true);
  assert.equal(controller.state.heading, 0);
  assert.ok(fan.cells.length > 0);
  assert.ok(fan.cells.every(cell =>
    cell.options.every(option => option.path[0].heading === 0)));
  assert.equal(renderedFan, fan);
});
