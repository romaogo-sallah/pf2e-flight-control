import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFallDamage,
  getFallSurfaceOptions,
  getFirstFallSurfaceElevation
} from '../scripts/foundry/fall-rules.mjs';

test('lists lower surface zones from nearest to farthest and supports ground without levels', () => {
  const scene = {
    levels: [
      { name: 'Ground', elevation: { bottom: 0, top: 10 } },
      { name: 'First floor', elevation: { bottom: 10, top: 20 } },
      { name: 'Upper floor', elevation: { bottom: 30, top: 40 } }
    ]
  };

  assert.deepEqual(getFallSurfaceOptions(scene, 35), [
    { elevation: 30, label: 'Upper floor (30 ft)' },
    { elevation: 10, label: 'First floor (10 ft)' },
    { elevation: 0, label: 'Ground (0 ft)' }
  ]);
  assert.deepEqual(getFallSurfaceOptions(scene, 10), [
    { elevation: 0, label: 'Ground (0 ft)' }
  ]);
  assert.deepEqual(getFallSurfaceOptions({}, 0), []);
  assert.deepEqual(getFallSurfaceOptions({}, 35), [
    { elevation: 0, label: 'Ground (0 ft)' }
  ]);
  assert.equal(getFirstFallSurfaceElevation(scene, 35), 30);
  assert.equal(getFirstFallSurfaceElevation(scene, 10), 0);
  assert.equal(getFirstFallSurfaceElevation(scene, 0), null);
  assert.equal(getFirstFallSurfaceElevation({}, 35), 0);
});

test('calculates half-distance damage after Cat Fall rank and equipped fall reductions', () => {
  const catFallActor = {
    items: [{ type: 'feat', slug: 'cat-fall' }],
    skills: { acrobatics: { rank: 2 } }
  };
  assert.deepEqual(calculateFallDamage(catFallActor, 40), {
    fallDistance: 40,
    distanceReduction: 25,
    adjustedDistance: 15,
    damage: 7,
    preventsDamage: false
  });

  const legendaryCatFall = {
    ...catFallActor,
    skills: { acrobatics: { rank: 4 } }
  };
  assert.equal(calculateFallDamage(legendaryCatFall, 100).damage, 0);
  assert.equal(calculateFallDamage(legendaryCatFall, 100).preventsDamage, true);

  const upgradedCatFall = {
    ...catFallActor,
    skills: { acrobatics: { rank: 1 } },
    items: [
      ...catFallActor.items,
      { slug: 'daredevil-boots', isEquipped: true }
    ]
  };
  assert.equal(calculateFallDamage(upgradedCatFall, 40).distanceReduction, 25);

  const glidingMembranes = {
    items: [{ slug: 'gliding-membranes-greater', isEquipped: true }]
  };
  assert.equal(calculateFallDamage(glidingMembranes, 80).damage, 15);

  const combinedReductions = {
    ...catFallActor,
    skills: { acrobatics: { rank: 1 } },
    items: [
      ...catFallActor.items,
      { slug: 'gliding-membranes-lesser', isEquipped: true }
    ]
  };
  assert.equal(calculateFallDamage(combinedReductions, 40).distanceReduction, 35);
  assert.equal(calculateFallDamage(combinedReductions, 40).damage, 2);
});
