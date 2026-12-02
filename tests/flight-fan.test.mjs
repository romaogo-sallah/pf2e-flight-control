import test from 'node:test';
import assert from 'node:assert/strict';
import { generateFlightFan, arrowRotationForRelativeTurn } from '../scripts/core/flight-fan.mjs';

const countTable = {
  15: {20:0,15:0,5:12,0:33,'-5':11,'-15':6,'-20':5},
  25: {20:0,15:0,5:40,0:47,'-5':23,'-15':26,'-20':25},
  35: {20:0,15:0,5:68,0:33,'-5':35,'-15':44,'-20':57},
  60: {20:5,15:27,5:75,0:112,'-5':100,'-15':127,'-20':110},
  90: {20:75,15:135,5:197,0:258,'-5':236,'-15':329,'-20':302}
};

test('approved v0.3 fan cell counts', () => {
  for (const [speedText, deltas] of Object.entries(countTable)) {
    const speed = Number(speedText);
    for (const [deltaText, expected] of Object.entries(deltas)) {
      const delta = Number(deltaText);
      const fan = generateFlightFan({
        x: 0, y: 0, heading: 2, currentSpeed: speed,
        remainingMovement: speed, elevation: 60,
        targetElevation: 60 + delta
      });
      assert.equal(fan.cells.length, expected, `${speed} ft target delta ${delta}`);
    }
  }
});

test('zero budget returns no route', () => {
  const fan = generateFlightFan({ remainingMovement: 0, currentSpeed: 60 });
  assert.equal(fan.cells.length, 0);
});

test('invalid elevation alignment and headings are rejected', () => {
  assert.throws(() => generateFlightFan({ elevation: 60, targetElevation: 62 }), RangeError);
  assert.throws(() => generateFlightFan({ heading: 8 }), RangeError);
});

test('arrow rotation combines fan course with relative route turn', () => {
  assert.equal(arrowRotationForRelativeTurn(0, 2), Math.PI / 2);
  assert.equal(arrowRotationForRelativeTurn(1, 2), 3 * Math.PI / 4);
  assert.equal(arrowRotationForRelativeTurn(7, 4), 3 * Math.PI / 4);
  assert.throws(() => arrowRotationForRelativeTurn(8, 2), RangeError);
});

test('reachable fan geometry rotates with the starting course', () => {
  const east = generateFlightFan({
    heading: 2, currentSpeed: 60, remainingMovement: 60,
    elevation: 5, targetElevation: 5
  });
  const south = generateFlightFan({
    heading: 4, currentSpeed: 60, remainingMovement: 60,
    elevation: 5, targetElevation: 5
  });
  const eastRotated = east.cells.map(cell => `${-cell.y},${cell.x}`).sort();
  const southCells = south.cells.map(cell => `${cell.x},${cell.y}`).sort();
  assert.deepEqual(southCells, eastRotated);
});

test('all rendered paths are adjacent and costs match', () => {
  const fan = generateFlightFan({
    x: 0, y: 0, heading: 2, currentSpeed: 60,
    remainingMovement: 60, elevation: 60, targetElevation: 60
  });
  for (const cell of fan.cells) {
    for (const option of cell.options) {
      let previous = { x: 0, y: 0, elevation: 60 };
      let sum = 0;
      for (const step of option.path) {
        assert.ok(Math.max(Math.abs(step.x - previous.x), Math.abs(step.y - previous.y)) <= 1);
        sum += step.cost;
        assert.ok(step.remaining >= -1e-9);
        previous = step;
      }
      assert.ok(Math.abs(sum - option.cost) < 1e-9);
      assert.equal(previous.elevation, 60);
      assert.equal(option.remainingMovement >= 0, true);
    }
  }
});
