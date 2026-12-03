import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightHud } from '../scripts/foundry/flight-hud.mjs';

function fakeElement() {
  const text = () => ({ textContent: '', disabled: false });
  const minimize = {
    ...text(),
    title: '',
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; }
  };
  const heading = { value: '', options: [] };
  const classNames = new Set();
  const elements = new Map([
    ['.fc-heading', heading],
    ['.fc-max-speed', text()],
    ['.fc-speed', text()],
    ['.fc-altitude', text()],
    ['.fc-remaining', text()],
    ['.fc-maneuvers', text()],
    ['[data-action="reverse"]', text()],
    ['[data-action="undo"]', text()],
    ['.fc-minimize', minimize]
  ]);
  return {
    hidden: true,
    classes: classNames,
    classList: {
      toggle(name, enabled) {
        if (enabled) classNames.add(name);
        else classNames.delete(name);
      }
    },
    querySelector: selector => elements.get(selector),
    controls: elements
  };
}

test('HUD can close, reopen, minimize, and restore', () => {
  const element = fakeElement();
  const markerVisibility = [];
  const controller = {
    token: { actor: {} },
    overlay: {
      setDirectionMarkerVisible: visible => markerVisibility.push(visible)
    },
    state: {
      heading: 0,
      selectedSpeed: 30,
      targetElevation: 10,
      elevation: 5,
      remainingMovement: 20,
      maneuverAllowance: 1,
      maneuverAllowanceUsed: 0
    },
    canSetHeading: () => true
  };
  const hud = new FlightHud(controller);
  hud.element = element;

  hud.close();
  assert.equal(element.hidden, true);
  assert.deepEqual(markerVisibility, [false]);

  hud.open();
  assert.equal(element.hidden, false);
  assert.equal(hud.isMinimized, false);
  assert.deepEqual(markerVisibility, [false, true]);

  hud.toggleMinimized();
  assert.equal(element.classes.has('is-minimized'), true);
  assert.equal(element.controls.get('.fc-minimize').textContent, '□');
  hud.toggleMinimized();
  assert.equal(element.classes.has('is-minimized'), false);
  assert.equal(element.controls.get('.fc-minimize').textContent, '−');
});

test('Fall action dispatches without Land or Exit actions', () => {
  const actions = [];
  const hud = new FlightHud({
    state: {},
    fall: () => {
      actions.push('fall');
      return Promise.resolve(true);
    },
    setTargetElevation: () => actions.push('land'),
    persist: () => actions.push('exit'),
    refresh: () => actions.push('exit')
  });
  hud.render = () => {};

  hud.onAction('land');
  hud.onAction('exit');
  hud.onAction('fall');

  assert.deepEqual(actions, ['fall']);
});

test('Undo is enabled only while a committed route can be restored', () => {
  const element = fakeElement();
  const state = {
    heading: 0,
    selectedSpeed: 30,
    targetElevation: 0,
    elevation: 0,
    remainingMovement: 30,
    maneuverAllowance: 1,
    maneuverAllowanceUsed: 0,
    undo: null,
    undoHistory: []
  };
  const hud = new FlightHud({
    token: { actor: { system: { movement: { speeds: { fly: { value: 30 } } } } } },
    state,
    canSetHeading: () => true
  });
  hud.element = element;
  hud.positionRestored = true;

  hud.render();
  assert.equal(element.controls.get('[data-action="undo"]').disabled, true);

  state.undoHistory.push({});
  hud.render();
  assert.equal(element.controls.get('[data-action="undo"]').disabled, false);
});

test('HUD titlebar dragging saves the position and removes listeners on release', async () => {
  const listeners = new Map();
  let savedSetting;
  globalThis.game = {
    settings: {
      set: async (...args) => { savedSetting = args; }
    }
  };
  globalThis.window = {
    innerWidth: 800,
    innerHeight: 600,
    addEventListener: (type, handler) => listeners.set(type, handler),
    removeEventListener: type => listeners.delete(type)
  };
  const titlebarHandlers = {};
  const root = {
    style: {},
    offsetWidth: 200,
    offsetHeight: 100,
    getBoundingClientRect: () => ({ left: 20, top: 30 }),
    querySelector: () => ({
      addEventListener: (type, handler) => { titlebarHandlers[type] = handler; }
    })
  };
  const hud = new FlightHud({ state: {} });
  hud.enableDragging(root);
  titlebarHandlers.pointerdown({
    button: 0,
    clientX: 40,
    clientY: 50,
    target: { closest: () => null },
    preventDefault() {}
  });
  listeners.get('pointermove')({ clientX: 100, clientY: 80 });

  assert.equal(root.style.left, '80px');
  assert.equal(root.style.top, '60px');

  await listeners.get('pointerup')();
  assert.equal(listeners.has('pointermove'), false);
  assert.deepEqual(savedSetting, [
    'pf2e-flight-control',
    'windowPosition',
    { left: 80, top: 60 }
  ]);
});

test('HUD restores its saved position clamped to the current viewport', () => {
  globalThis.window = { innerWidth: 800, innerHeight: 600 };
  globalThis.game = {
    settings: {
      get: () => ({ left: 900, top: -20 })
    }
  };
  const root = {
    offsetWidth: 200,
    offsetHeight: 100,
    style: {}
  };

  new FlightHud({ state: {} }).restorePosition(root);

  assert.equal(root.style.left, '600px');
  assert.equal(root.style.top, '0px');
  assert.equal(root.style.bottom, 'auto');
});
