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
      getOffset: () => ({ i: 0, j: 0 }),
      isAdjacent: (from, to) => {
        if (from.i === 0 && from.j === 0 && to.i === -1 && to.j === 0) {
          adjacentNorthStep = true;
        }
        return true;
      }
    }
  };
  let adjacentNorthStep = false;

  const token = {
    actor: {
      system: { movement: { speeds: { fly: { value: 60 } } } },
      testUserPermission: () => true
    },
    center: { x: 50, y: 50 },
    document: {
      elevation: 0,
      movementAction: 'fly',
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      setFlag: async () => {}
    }
  };
  let renderedFan = null;
  let markerHeading = null;
  let markerOrigin = null;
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
      render(fan, onSelect, heading, origin) {
        renderedFan = fan;
        markerHeading = heading;
        markerOrigin = origin;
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
  assert.equal(markerHeading, 0);
  assert.equal(markerOrigin, token.center);
  assert.equal(renderedFan, fan);
  assert.equal(adjacentNorthStep, true);
});

test('does not start or render flight controls for a token without fly speed', () => {
  globalThis.game = { user: { isGM: true } };
  globalThis.CONST = {
    GRID_TYPES: { SQUARE: 1 },
    DOCUMENT_PERMISSION_LEVELS: { OWNER: 3 }
  };
  globalThis.canvas = {
    scene: { grid: { units: 'ft', distance: 5 } },
    grid: { type: 1, size: 100 }
  };
  const token = {
    actor: { system: { movement: { speeds: { land: { value: 30 } } } } },
    document: { elevation: 0, movementAction: 'walk' }
  };
  let cleared = 0;
  let rendered = 0;
  const controller = new FlightController({
    token,
    state: {
      active: true,
      selectedSpeed: 30,
      remainingMovement: 30,
      spentThisFly: 0,
      heading: 2,
      elevation: 0,
      targetElevation: 0,
      distanceSinceTurn: 0,
      diagonalParity: 0
    },
    overlay: {
      clear() { cleared++; },
      render() { rendered++; }
    }
  });

  assert.equal(controller.startNewFly(), null);
  assert.equal(controller.state.active, false);
  assert.equal(controller.refresh(), null);
  assert.equal(cleared, 2);
  assert.equal(rendered, 0);
});

test('does not start or render flight controls when a non-fly movement mode is selected', () => {
  globalThis.game = { user: { isGM: true } };
  globalThis.CONST = {
    GRID_TYPES: { SQUARE: 1 },
    DOCUMENT_PERMISSION_LEVELS: { OWNER: 3 }
  };
  globalThis.canvas = {
    scene: { grid: { units: 'ft', distance: 5 } },
    grid: { type: 1, size: 100 }
  };
  const token = {
    actor: { system: { movement: { speeds: { fly: { value: 60 } } } } },
    document: { elevation: 0, movementAction: 'walk' }
  };
  let cleared = 0;
  let rendered = 0;
  const controller = new FlightController({
    token,
    state: {
      active: true,
      selectedSpeed: 60,
      remainingMovement: 60,
      spentThisFly: 0,
      heading: 2,
      elevation: 0,
      targetElevation: 0,
      distanceSinceTurn: 0,
      diagonalParity: 0
    },
    overlay: {
      clear() { cleared++; },
      render() { rendered++; }
    }
  });

  assert.equal(controller.startNewFly(), null);
  assert.equal(controller.state.active, false);
  assert.equal(controller.refresh(), null);
  assert.equal(cleared, 2);
  assert.equal(rendered, 0);
});

test('flight fan stops at blocking walls and does not simulate beyond them', () => {
  globalThis.game = { user: { isGM: true } };
  globalThis.CONST = {
    GRID_TYPES: { SQUARE: 1 },
    DOCUMENT_PERMISSION_LEVELS: { OWNER: 3 }
  };
  globalThis.canvas = {
    scene: { grid: { units: 'ft', distance: 5 } },
    grid: {
      type: 1,
      size: 100,
      getOffset: ({ x, y }) => ({ i: Math.floor(y / 100), j: Math.floor(x / 100) }),
      getCenterPoint: ({ i, j }) => ({ x: (j + 0.5) * 100, y: (i + 0.5) * 100 }),
      isAdjacent: () => true
    }
  };
  const token = {
    actor: { system: { movement: { speeds: { fly: { value: 30 } } } } },
    document: {
      elevation: 10,
      movementAction: 'fly',
      x: 0,
      y: 0,
      width: 1,
      height: 1
    },
    checkCollision(destination, { origin, mode }) {
      assert.equal(mode, 'any');
      return origin.x < 100 && destination.x >= 100;
    }
  };
  let renderedFan = null;
  const controller = new FlightController({
    token,
    state: {
      active: true,
      selectedSpeed: 30,
      remainingMovement: 30,
      spentThisFly: 0,
      heading: 6,
      elevation: 10,
      targetElevation: 10,
      distanceSinceTurn: 0,
      diagonalParity: 0
    },
    overlay: {
      clear() {},
      render(fan) { renderedFan = fan; }
    }
  });

  const fan = controller.refresh();
  assert.ok(fan.cells.length > 0);
  assert.ok(fan.cells.every(cell => cell.x <= 0));
  assert.equal(renderedFan, fan);
});

test('flight fan changes when its target altitude crosses a wall height range', () => {
  globalThis.game = { user: { isGM: true } };
  globalThis.CONST = {
    GRID_TYPES: { SQUARE: 1 },
    DOCUMENT_PERMISSION_LEVELS: { OWNER: 3 },
    WALL_MOVEMENT_TYPES: { NONE: 0 }
  };
  const scene = {
    grid: { units: 'ft', distance: 5 },
    levels: [{ elevation: { bottom: 20, top: 900 } }],
    walls: {
      contents: [{
        c: [200, -5000, 200, 5000],
        elevation: 0,
        move: 1,
        flags: { 'wall-height': { bottom: 0, top: 20 } }
      }]
    }
  };
  globalThis.canvas = {
    scene,
    grid: {
      type: 1,
      size: 100,
      getOffset: ({ x, y }) => ({ i: Math.floor(y / 100), j: Math.floor(x / 100) }),
      getCenterPoint: ({ i, j }) => ({ x: (j + 0.5) * 100, y: (i + 0.5) * 100 }),
      isAdjacent: () => true
    }
  };
  globalThis.CONFIG = {};
  const token = {
    actor: { system: { movement: { speeds: { fly: { value: 60 } } } } },
    document: {
      parent: scene,
      elevation: 35,
      movementAction: 'fly',
      x: 0,
      y: 0,
      width: 1,
      height: 1
    },
    checkCollision: () => assert.fail('flight fan should use altitude-aware scene walls')
  };
  const controller = new FlightController({
    token,
    state: {
      active: true,
      selectedSpeed: 60,
      remainingMovement: 60,
      spentThisFly: 0,
      heading: 0,
      elevation: 35,
      targetElevation: 35,
      distanceSinceTurn: 0,
      diagonalParity: 0
    },
    overlay: { clear() {}, render() {} }
  });

  const aboveWallFan = controller.refresh();
  assert.ok(aboveWallFan.cells.some(cell => cell.x >= 2));
  const belowWallFan = controller.setTargetElevation(5);
  assert.ok(belowWallFan.cells.length > 0);
  assert.ok(belowWallFan.cells.every(cell => cell.x < 2));
});

test('refresh synchronizes current altitude after a manual token elevation change', () => {
  const document = { elevation: 25 };
  const controller = new FlightController({
    token: { document },
    state: {
      active: false,
      elevation: 10,
      targetElevation: 10
    },
    overlay: { clear() {} }
  });

  controller.refresh();
  assert.equal(controller.state.elevation, 25);
  assert.equal(controller.state.targetElevation, 25);

  document.elevation = 30;
  controller.state.targetElevation = 20;
  controller.refresh();
  assert.equal(controller.state.elevation, 30);
  assert.equal(controller.state.targetElevation, 20);
});

test('fall moves to the selected surface and applies PF2e fall damage', async () => {
  globalThis.game = {
    user: { isGM: true },
    modules: new Map(),
    pf2e: {
      actions: {
        get: slug => {
          assert.equal(slug, 'arrest-a-fall');
          return {
            use: async options => {
              assert.equal(options.statistic, 'reflex');
              assert.equal(options.event, fallEvent);
              return [{ outcome: 'failure' }];
            }
          };
        }
      }
    }
  };
  globalThis.CONST = {
    GRID_TYPES: { SQUARE: 1 },
    DOCUMENT_PERMISSION_LEVELS: { OWNER: 3 }
  };
  const scene = {
    grid: { units: 'ft', distance: 5 },
    levels: [
      { id: 'lower', elevation: { bottom: 0, top: 10 } },
      { id: 'upper', elevation: { bottom: 10, top: 20 } }
    ]
  };
  globalThis.canvas = { scene, grid: { type: 1 } };
  globalThis.Dialog = {
    wait: async () => ({ surfaceElevation: 10, arrestStatistic: 'reflex' })
  };
  const warnings = [];
  globalThis.ui = { notifications: { warn: message => warnings.push(message) } };
  const messages = [];
  class DamageRoll {
    constructor(formula) {
      this.formula = formula;
      this.total = 2;
    }
    async evaluate() { return this; }
    async toMessage(message) { messages.push({ formula: this.formula, message }); }
  }
  globalThis.CONFIG = { Dice: { rolls: [DamageRoll] } };
  globalThis.ChatMessage = { getSpeaker: () => ({ alias: 'Flying actor' }) };
  let appliedDamage = null;
  const conditions = [];
  const actor = {
    items: [],
    system: { attributes: { hp: { value: 20 } } },
    applyDamage: async data => {
      appliedDamage = data;
      actor.system.attributes.hp.value -= data.damage.total;
    },
    toggleCondition: async (slug, options) => conditions.push({ slug, options })
  };
  const document = {
    parent: scene,
    name: 'Flying actor',
    elevation: 15,
    x: 100,
    y: 200,
    update: async changes => Object.assign(document, changes),
    setFlag: async () => {}
  };
  const controller = new FlightController({
    token: { actor, document },
    state: {
      active: true,
      stopped: false,
      selectedSpeed: 30,
      remainingMovement: 10,
      spentThisFly: 20,
      elevation: 15,
      targetElevation: 15,
      heading: 2,
      distanceSinceTurn: 0,
      diagonalParity: 0,
      undo: {},
      undoHistory: [{}]
    },
    overlay: { clear() {}, render() {} }
  });

  const fallEvent = { type: 'click' };
  assert.equal(await controller.fall(fallEvent), true);
  assert.equal(document.elevation, 10);
  assert.equal(document.x, 100);
  assert.equal(document.y, 200);
  assert.equal(controller.state.active, false);
  assert.equal(controller.state.stopped, true);
  assert.equal(controller.state.remainingMovement, 0);
  assert.equal(controller.state.undo, null);
  assert.deepEqual(controller.state.undoHistory, []);
  assert.equal(messages[0].formula, '2[bludgeoning]');
  assert.equal(messages[0].message.flags.pf2e.suppressDamageButtons, true);
  assert.equal(appliedDamage.damage.formula, '2[bludgeoning]');
  assert.equal(appliedDamage.rollOptions.has('fall-damage'), true);
  assert.deepEqual(conditions, [{ slug: 'prone', options: { active: true } }]);
  assert.deepEqual(warnings, []);
});

test('fall can target a lower level and a successful Arrest a Fall check prevents damage', async () => {
  globalThis.game = {
    user: { isGM: true },
    modules: new Map(),
    pf2e: {
      actions: {
        get: slug => {
          assert.equal(slug, 'arrest-a-fall');
          return {
            use: async options => {
              assert.equal(options.statistic, 'acrobatics');
              assert.equal(options.actors[0], actor);
              return [{ outcome: 'success' }];
            }
          };
        }
      }
    }
  };
  globalThis.CONST = {
    GRID_TYPES: { SQUARE: 1 },
    DOCUMENT_PERMISSION_LEVELS: { OWNER: 3 }
  };
  const scene = {
    grid: { units: 'ft', distance: 5 },
    levels: [
      { name: 'Ground', elevation: { bottom: 0, top: 10 } },
      { name: 'First floor', elevation: { bottom: 10, top: 20 } },
      { name: 'Roof', elevation: { bottom: 20, top: 30 } }
    ]
  };
  globalThis.canvas = { scene, grid: { type: 1 } };
  globalThis.Dialog = {
    wait: async () => ({ surfaceElevation: 0, arrestStatistic: 'acrobatics' })
  };
  globalThis.ui = { notifications: { warn() {} } };
  class DamageRoll {
    constructor(formula) { this.formula = formula; }
    async evaluate() { return this; }
    async toMessage() {}
  }
  globalThis.CONFIG = { Dice: { rolls: [DamageRoll] } };
  globalThis.ChatMessage = { getSpeaker: () => ({ alias: 'Flying actor' }) };
  const actor = {
    items: [],
    system: { attributes: { hp: { value: 20 } } },
    applyDamage: async () => assert.fail('successful Arrest a Fall must prevent damage'),
    toggleCondition: async () => assert.fail('no damage means the actor stays standing')
  };
  const document = {
    parent: scene,
    elevation: 25,
    x: 100,
    y: 200,
    update: async changes => Object.assign(document, changes),
    setFlag: async () => {}
  };
  const controller = new FlightController({
    token: { actor, document },
    state: {
      active: true,
      selectedSpeed: 30,
      remainingMovement: 10,
      spentThisFly: 20,
      elevation: 25,
      targetElevation: 25,
      heading: 2,
      distanceSinceTurn: 0,
      diagonalParity: 0
    },
    overlay: { clear() {}, render() {} }
  });

  assert.equal(await controller.fall(), true);
  assert.equal(document.elevation, 0);
  assert.equal(document.x, 100);
  assert.equal(document.y, 200);
});

test('fall does not apply prone when PF2e prevents all rolled damage', async () => {
  globalThis.game = { user: { isGM: true }, modules: new Map() };
  globalThis.CONST = {
    GRID_TYPES: { SQUARE: 1 },
    DOCUMENT_PERMISSION_LEVELS: { OWNER: 3 }
  };
  const scene = {
    grid: { units: 'ft', distance: 5 },
    levels: [{ elevation: { bottom: 0, top: 10 } }]
  };
  globalThis.canvas = { scene, grid: { type: 1 } };
  globalThis.Dialog = {
    wait: async () => ({ surfaceElevation: 0, arrestStatistic: '' })
  };
  globalThis.ui = { notifications: { warn() {} } };
  class DamageRoll {
    constructor(formula) {
      this.formula = formula;
      this.total = 5;
    }
    async evaluate() { return this; }
    async toMessage() {}
  }
  globalThis.CONFIG = { Dice: { rolls: [DamageRoll] } };
  globalThis.ChatMessage = { getSpeaker: () => ({ alias: 'Immune actor' }) };
  const actor = {
    items: [],
    system: { attributes: { hp: { value: 20 } } },
    applyDamage: async () => {},
    toggleCondition: async () => assert.fail('an immune actor takes no damage and stays standing')
  };
  const document = {
    parent: scene,
    elevation: 15,
    update: async changes => Object.assign(document, changes),
    setFlag: async () => {}
  };
  const controller = new FlightController({
    token: { actor, document },
    state: {
      active: true,
      selectedSpeed: 30,
      remainingMovement: 10,
      spentThisFly: 20,
      elevation: 15,
      targetElevation: 15,
      heading: 2,
      distanceSinceTurn: 0,
      diagonalParity: 0
    },
    overlay: { clear() {}, render() {} }
  });

  assert.equal(await controller.fall(), true);
});

test('fall does not move when no lower surface is defined', async () => {
  globalThis.game = { user: { isGM: true }, modules: new Map() };
  globalThis.CONST = {
    GRID_TYPES: { SQUARE: 1 },
    DOCUMENT_PERMISSION_LEVELS: { OWNER: 3 }
  };
  const scene = {
    grid: { units: 'ft', distance: 5 },
    levels: [{ elevation: { bottom: 0, top: 10 } }]
  };
  globalThis.canvas = { scene, grid: { type: 1 } };
  globalThis.Dialog = { wait: async () => null };
  const warnings = [];
  globalThis.ui = { notifications: { warn: message => warnings.push(message) } };
  const document = {
    parent: scene,
    elevation: 0,
    update: async () => { throw new Error('Should not move without a lower surface'); }
  };
  const controller = new FlightController({
    token: { actor: {}, document },
    state: { elevation: 0, selectedSpeed: 30 },
    overlay: { clear() {} }
  });

  assert.equal(await controller.fall(), false);
  assert.equal(document.elevation, 0);
  assert.deepEqual(warnings, ['No lower surface zone is defined below this token.']);
});

test('mid-flight course changes cost a maneuver and cannot reverse 180 degrees', () => {
  globalThis.game = { user: { isGM: false } };
  globalThis.CONST = {
    GRID_TYPES: { SQUARE: 1 },
    DOCUMENT_PERMISSION_LEVELS: { OWNER: 3 }
  };
  globalThis.canvas = {
    scene: { grid: { units: 'ft', distance: 5 } },
    grid: { type: 1, size: 100, getOffset: () => ({ i: 0, j: 0 }) }
  };
  const token = {
    actor: {
      testUserPermission: () => true,
      system: { movement: { speeds: { fly: { value: 60 } } } }
    },
    center: { x: 50, y: 50 },
    document: {
      elevation: 0,
      movementAction: 'fly',
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      setFlag: async () => {}
    }
  };
  const controller = new FlightController({
    token,
    state: {
      active: true,
      stopped: false,
      heading: 2,
      selectedSpeed: 60,
      elevation: 0,
      targetElevation: 0,
      spentThisFly: 10,
      remainingMovement: 35,
      distanceSinceTurn: 10,
      turnSide: 1,
      maneuverAllowance: 2,
      maneuverAllowanceUsed: 0
    },
    overlay: { clear() {}, render() {} }
  });

  assert.ok(controller.setHeading(3));
  assert.equal(controller.state.heading, 3);
  assert.equal(controller.state.maneuverAllowanceUsed, 1);
  assert.equal(controller.state.distanceSinceTurn, 0);
  assert.equal(controller.state.turnSide, 0);
  assert.equal(controller.canSetHeading(7), false);
  assert.equal(controller.state.remainingMovement, 35);
});

test('a 180-degree maneuver preserves movement and keeps the flight fan active', () => {
  globalThis.game = { user: { isGM: false } };
  globalThis.CONST = {
    GRID_TYPES: { SQUARE: 1 },
    DOCUMENT_PERMISSION_LEVELS: { OWNER: 3 }
  };
  globalThis.canvas = {
    scene: { grid: { units: 'ft', distance: 5 } },
    grid: { type: 1, size: 100, getOffset: () => ({ i: 0, j: 0 }) }
  };
  const token = {
    actor: {
      testUserPermission: () => true,
      system: { movement: { speeds: { fly: { value: 60 } } } }
    },
    center: { x: 50, y: 50 },
    document: {
      elevation: 0,
      movementAction: 'fly',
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
      stopped: true,
      heading: 2,
      selectedSpeed: 60,
      elevation: 0,
      targetElevation: 0,
      spentThisFly: 10,
      remainingMovement: 35,
      distanceSinceTurn: 10,
      diagonalParity: 1,
      maneuverAllowance: 2,
      maneuverAllowanceUsed: 0
    },
    overlay: {
      clear() {},
      render(fan) { renderedFan = fan; }
    }
  });

  assert.equal(controller.reverse(), true);
  assert.equal(controller.state.active, true);
  assert.equal(controller.state.stopped, false);
  assert.equal(controller.state.heading, 6);
  assert.equal(controller.state.remainingMovement, 35);
  assert.equal(controller.state.spentThisFly, 10);
  assert.equal(controller.state.maneuverAllowanceUsed, 1);
  assert.ok(renderedFan.cells.length > 0);
});

test('undo restores the last five token positions and flight states', async () => {
  globalThis.game = { user: { isGM: true } };
  globalThis.CONST = {
    GRID_TYPES: { SQUARE: 1 },
    DOCUMENT_PERMISSION_LEVELS: { OWNER: 3 }
  };
  globalThis.canvas = {
    scene: { grid: { units: 'ft', distance: 5 } },
    grid: {
      type: 1,
      size: 100,
      getOffset: () => ({ i: 0, j: 0 }),
      getCenterPoint: ({ i, j }) => ({ x: (j + 0.5) * 100, y: (i + 0.5) * 100 })
    }
  };
  const updates = [];
  const document = {
    elevation: 0,
    movementAction: 'fly',
    x: 100,
    y: 200,
    width: 1,
    height: 1,
    update: async changes => {
      updates.push(changes);
      Object.assign(document, changes);
    },
    setFlag: async () => {}
  };
  const controller = new FlightController({
    token: {
      actor: { system: { movement: { speeds: { fly: { value: 30 } } } } },
      center: { x: 150, y: 250 },
      document
    },
    state: {
      active: true,
      stopped: false,
      elevation: 0,
      selectedSpeed: 30,
      remainingMovement: 30,
      spentThisFly: 0,
      heading: 2,
      targetElevation: 5,
      distanceSinceTurn: 0,
      diagonalParity: 0
    },
    overlay: { clear() {}, render() {} }
  });

  for (let move = 1; move <= 6; move++) {
    const remainingMovement = 30 - move * 5;
    await controller.commitRoute({
      path: [{
        x: move + 1,
        y: 3,
        heading: 2,
        elevation: 5,
        remaining: remainingMovement
      }],
      elevation: 5,
      heading: 2,
      remainingMovement,
      distanceSinceTurn: move * 5,
      diagonalParity: 0,
      turnSide: 0
    });
  }
  assert.equal(controller.state.undoHistory.length, 5);
  for (let move = 0; move < 5; move++) {
    assert.ok(await controller.undo());
  }

  assert.equal(updates.length, 11);
  assert.deepEqual(
    { x: document.x, y: document.y, elevation: document.elevation },
    { x: 200, y: 300, elevation: 5 }
  );
  assert.equal(controller.state.remainingMovement, 25);
  assert.equal(controller.state.undoHistory.length, 0);
  assert.equal(await controller.undo(), false);
});

test('waits for GALC to change levels before committing the next flight step', async () => {
  const scene = {
    flags: { galc: { behavior: 'on' } },
    levels: [
      { id: 'lower', elevation: { bottom: 0, top: 10 }, flags: { galc: {} } },
      { id: 'upper', elevation: { bottom: 10, top: 20 }, flags: { galc: {} } }
    ]
  };
  globalThis.game = {
    user: { isGM: true },
    modules: new Map([['galc', { active: true }]]),
    settings: { get: (_moduleId, key) => key === 'defaultSB' ? 'on' : 'included' }
  };
  globalThis.canvas = {
    scene,
    grid: {
      size: 100,
      getCenterPoint: ({ i, j }) => ({ x: (j + 0.5) * 100, y: (i + 0.5) * 100 })
    }
  };
  const updates = [];
  const document = {
    name: 'Flying token',
    elevation: 0,
    level: 'lower',
    parent: scene,
    width: 1,
    height: 1,
    update: async changes => {
      updates.push({ elevation: changes.elevation, level: document.level });
      document.elevation = changes.elevation;
      if (changes.elevation === 10) {
        setTimeout(() => { document.level = 'upper'; }, 30);
      }
    },
    setFlag: async () => {}
  };
  const controller = new FlightController({
    token: { actor: {}, document },
    state: {
      active: false,
      elevation: 0,
      selectedSpeed: 20,
      remainingMovement: 20,
      spentThisFly: 0,
      heading: 0,
      targetElevation: 0,
      distanceSinceTurn: 0,
      diagonalParity: 0
    },
    overlay: { clear() {}, render() {} }
  });

  await controller.commitRoute({
    path: [
      { x: 0, y: -1, heading: 0, elevation: 10, remaining: 15 },
      { x: 0, y: -2, heading: 0, elevation: 15, remaining: 10 }
    ],
    elevation: 15,
    heading: 0,
    remainingMovement: 10,
    distanceSinceTurn: 10,
    diagonalParity: 0,
    turnSide: 0
  });

  assert.deepEqual(updates, [
    { elevation: 10, level: 'lower' },
    { elevation: 15, level: 'upper' }
  ]);
  assert.equal(controller.state.elevation, 15);
});
