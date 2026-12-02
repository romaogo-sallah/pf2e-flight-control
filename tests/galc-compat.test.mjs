import test from 'node:test';
import assert from 'node:assert/strict';
import { getGalcLevelChangeTarget, waitForGalcLevelChange } from '../scripts/foundry/galc-compat.mjs';

function setupGalc(scene, { enabled = true, inclusion = 'included' } = {}) {
  globalThis.game = {
    modules: new Map([['galc', { active: true }]]),
    settings: {
      get: (moduleId, key) => {
        assert.equal(moduleId, 'galc');
        return key === 'defaultSB' ? (enabled ? 'on' : 'off') : inclusion;
      }
    }
  };
  return {
    id: 'token',
    level: 'lower',
    parent: scene
  };
}

test('finds GALC level transitions using its auto-level group and inclusion rules', () => {
  const scene = {
    flags: { galc: { behavior: 'on' } },
    levels: [
      { id: 'lower', elevation: { bottom: 0, top: 10 }, flags: { galc: { group: 'main' } } },
      { id: 'upper', elevation: { bottom: 10, top: 20 }, flags: { galc: { group: 'main' } } },
      { id: 'other', elevation: { bottom: 10, top: 20 }, flags: { galc: { group: 'other' } } }
    ]
  };
  const token = setupGalc(scene);

  assert.equal(getGalcLevelChangeTarget(token, 10), 'upper');
  scene.flags.galc.behavior = 'off';
  assert.equal(getGalcLevelChangeTarget(token, 10), null);
  scene.flags.galc.behavior = 'on';
  scene.levels[1].flags.galc.inclusion = 'excluded';
  assert.equal(getGalcLevelChangeTarget(token, 10), null);
});

test('waits for the GALC level update before continuing route steps', async () => {
  const token = { level: 'lower' };
  setTimeout(() => { token.level = 'upper'; }, 30);

  assert.equal(await waitForGalcLevelChange(token, 'upper'), true);
});
