import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCellCenterPoint,
  isTokenMovementBlocked,
  getTokenGridPosition,
  getTokenPixelCenter
} from '../scripts/foundry/token-adapter.mjs';

test('maps Foundry row/column offsets to east/south engine coordinates', () => {
  globalThis.canvas = {
    grid: {
      size: 100,
      getOffset: ({ x, y }) => ({
        i: Math.floor(y / 100),
        j: Math.floor(x / 100)
      }),
      getCenterPoint: ({ i, j }) => ({
        x: (j + 0.5) * 100,
        y: (i + 0.5) * 100
      })
    }
  };
  const token = { center: { x: 250, y: 450 } };

  assert.deepEqual(getTokenGridPosition(token), { x: 2, y: 4 });
  assert.deepEqual(getCellCenterPoint({ x: 2, y: 4 }), { x: 250, y: 450 });
});

test('checks elevated movement between the centers of simulated grid cells', () => {
  globalThis.canvas = {
    grid: {
      getCenterPoint: ({ i, j }) => ({ x: (j + 0.5) * 100, y: (i + 0.5) * 100 })
    }
  };
  let collisionTest = null;
  const token = {
    checkCollision: (destination, options) => {
      collisionTest = { destination, options };
      return true;
    }
  };

  assert.equal(isTokenMovementBlocked(
    token,
    { x: 1, y: 2, elevation: 5 },
    { x: 2, y: 2, elevation: 10 }
  ), true);
  assert.deepEqual(collisionTest, {
    destination: { x: 250, y: 250, elevation: 10 },
    options: {
      origin: { x: 150, y: 250, elevation: 5 },
      type: 'move',
      mode: 'any'
    }
  });
});

test('uses Levels 3D collision checks across elevation boundaries', () => {
  globalThis.canvas = {
    grid: {
    getCenterPoint: ({ i, j }) => ({ x: (j + 0.5) * 100, y: (i + 0.5) * 100 })
    }
  };
  let collisionTest = null;
  globalThis.CONFIG = {
    Levels: {
    API: {
      testCollision: (origin, destination, type, options) => {
        collisionTest = { origin, destination, type, options };
        return { x: 200, y: 250, z: 7 };
      }
    }
    }
  };
  const token = { checkCollision: () => assert.fail('Levels 3D collision API should be used') };

  assert.equal(isTokenMovementBlocked(
    token,
    { x: 1, y: 2, elevation: 5 },
    { x: 2, y: 2, elevation: 10 }
  ), true);
  assert.deepEqual(collisionTest, {
    origin: { x: 150, y: 250, z: 5 },
    destination: { x: 250, y: 250, z: 10 },
    type: 'move',
    options: { source: token }
  });
});

test('checks walls on other Levels using their actual vertical ranges', () => {
  globalThis.canvas = {
    grid: {
      getCenterPoint: ({ i, j }) => ({ x: (j + 0.5) * 100, y: (i + 0.5) * 100 })
    }
  };
  globalThis.CONFIG = {};
  globalThis.CONST = {
    WALL_MOVEMENT_TYPES: { NONE: 0 },
    WALL_DOOR_STATES: { OPEN: 1 }
  };
  const scene = {
    walls: {
      contents: [{
        c: [200, 0, 200, 500],
        elevation: 0,
        move: 1,
        flags: { levels: { rangeTop: 20 } }
      }]
    }
  };
  const token = {
    document: { parent: scene },
    checkCollision: () => assert.fail('2D collision would incorrectly block this altitude')
  };

  assert.equal(isTokenMovementBlocked(
    token,
    { x: 1, y: 2, elevation: 35 },
    { x: 2, y: 2, elevation: 30 }
  ), false);
  assert.equal(isTokenMovementBlocked(
    token,
    { x: 1, y: 2, elevation: 25 },
    { x: 2, y: 2, elevation: 15 }
  ), true);
});

test('checks horizontal fan squares at the target altitude', () => {
  globalThis.canvas = {
    grid: {
      getCenterPoint: ({ i, j }) => ({ x: (j + 0.5) * 100, y: (i + 0.5) * 100 })
    }
  };
  globalThis.CONFIG = {};
  globalThis.CONST = { WALL_MOVEMENT_TYPES: { NONE: 0 } };
  const scene = {
    levels: [{ elevation: { bottom: 0, top: 20 } }],
    walls: {
      contents: [{
        c: [200, 0, 200, 500],
        elevation: 0,
        move: 1
      }]
    }
  };
  const token = {
    document: { parent: scene },
    checkCollision: () => assert.fail('2D collision would incorrectly block this altitude')
  };

  assert.equal(isTokenMovementBlocked(
    token,
    { x: 1, y: 2, elevation: 40 },
    { x: 2, y: 2, elevation: 35 },
    40
  ), false);
  assert.equal(isTokenMovementBlocked(
    token,
    { x: 1, y: 2, elevation: 40 },
    { x: 2, y: 2, elevation: 35 },
    0
  ), true);
});

test('uses wall-height ranges when checking walls across Levels', () => {
  globalThis.canvas = {
    grid: {
      getCenterPoint: ({ i, j }) => ({ x: (j + 0.5) * 100, y: (i + 0.5) * 100 })
    }
  };
  globalThis.CONFIG = {};
  globalThis.CONST = { WALL_MOVEMENT_TYPES: { NONE: 0 } };
  const scene = {
    levels: [{ elevation: { bottom: 20, top: 900 } }],
    walls: {
      contents: [{
        c: [200, 0, 200, 500],
        elevation: 0,
        move: 1,
        flags: { 'wall-height': { bottom: 0, top: 20 } }
      }]
    }
  };
  const token = {
    document: { parent: scene },
    checkCollision: () => assert.fail('2D collision would incorrectly block this altitude')
  };

  assert.equal(isTokenMovementBlocked(
    token,
    { x: 1, y: 2, elevation: 35 },
    { x: 2, y: 2, elevation: 35 },
    35
  ), false);
  assert.equal(isTokenMovementBlocked(
    token,
    { x: 1, y: 2, elevation: 25 },
    { x: 2, y: 2, elevation: 15 },
    15
  ), true);
  assert.equal(isTokenMovementBlocked(
    token,
    { x: 1, y: 2, elevation: 0 },
    { x: 2, y: 2, elevation: 0 },
    0
  ), true);
});

test('checks surface collisions on climb and descent segments', () => {
  globalThis.canvas = {
    grid: {
      getCenterPoint: ({ i, j }) => ({ x: (j + 0.5) * 100, y: (i + 0.5) * 100 })
    }
  };
  globalThis.CONFIG = {};
  let surfaceTransition = null;
  const scene = {
    walls: [],
    testSurfaceCollision: (origin, destination, options) => {
      surfaceTransition = { origin, destination, options };
      return true;
    }
  };
  const token = {
    document: { parent: scene },
    checkCollision: () => false
  };

  assert.equal(isTokenMovementBlocked(
    token,
    { x: 1, y: 2, elevation: 35 },
    { x: 2, y: 2, elevation: 30 },
    0
  ), true);
  assert.deepEqual(surfaceTransition, {
    origin: { x: 150, y: 250, elevation: 35 },
    destination: { x: 250, y: 250, elevation: 30 },
    options: { type: 'move', mode: 'any' }
  });
});

test('uses committed coordinates for fan position and the rendered center for the marker', () => {
  globalThis.canvas = {
    grid: {
      size: 100,
      sizeX: 100,
      sizeY: 100,
      getOffset: ({ x, y }) => ({
        i: Math.floor(y / 100),
        j: Math.floor(x / 100)
      })
    }
  };
  const renderedCenter = { x: 75, y: 125 };
  const token = {
    center: renderedCenter,
    document: {
      _source: { x: 400, y: 600, width: 1, height: 1 },
      width: 1,
      height: 1
    }
  };
  assert.equal(getTokenPixelCenter(token), renderedCenter);
  assert.deepEqual(getTokenGridPosition(token), { x: 4, y: 6 });
  assert.deepEqual(getTokenPixelCenter({
    center: null,
    document: { _source: { x: 100, y: 200, width: 2, height: 1 }, width: 2, height: 1 }
  }), { x: 200, y: 250 });
});
