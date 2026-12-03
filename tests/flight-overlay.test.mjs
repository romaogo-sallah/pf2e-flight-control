import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightOverlay } from '../scripts/foundry/flight-overlay.mjs';

class FakeDisplayObject {
  constructor() {
    this.destroyed = false;
    this.handlers = {};
    this.anchor = { set() {} };
    this.position = { set() {} };
  }

  on(type, handler) {
    this.handlers[type] = handler;
  }

  destroy() {
    this.destroyed = true;
  }
}

class FakeContainer extends FakeDisplayObject {
  constructor() {
    super();
    this.children = [];
  }

  addChild(child) {
    this.children.push(child);
    child.parent = this;
    return child;
  }

  removeChildren() {
    const children = this.children;
    this.children = [];
    return children;
  }

  setChildIndex(child, index) {
    this.children.splice(this.children.indexOf(child), 1);
    this.children.splice(index, 0, child);
  }
}

class FakeRectangle {
  constructor(x, y, width, height) {
    Object.assign(this, { x, y, width, height });
  }
}

class FakeGraphics extends FakeDisplayObject {
  beginFill() { return this; }
  drawRect() { return this; }
  drawCircle() { return this; }
  endFill() { return this; }
}

class FakeText extends FakeDisplayObject {
  constructor(text, style) {
    super();
    this.text = text;
    this.style = style;
  }
}

test('route arrows confirm movement only with a left-button tap', () => {
  const tooltip = { hidden: true, style: {} };
  globalThis.document = {
    querySelector: selector =>
      selector === '#pf2e-flight-control-tooltip' ? tooltip : null
  };
  globalThis.window = { innerWidth: 800, innerHeight: 600 };
  const controls = new FakeContainer();
  globalThis.PIXI = {
    Container: FakeContainer,
    Graphics: FakeGraphics,
    Text: FakeText,
    TextStyle: class {},
    Rectangle: FakeRectangle
  };
  globalThis.canvas = {
    controls,
    grid: {
      size: 100,
      getCenterPoint: ({ i, j }) => ({ x: (j + 0.5) * 100, y: (i + 0.5) * 100 })
    }
  };

  const cell = {
    x: 1,
    y: 0,
    heading: 2,
    direction: 'E',
    remainingMovement: 10,
    cost: 5,
    elevation: 0,
    turns: 0,
    path: [],
    options: [{}]
  };
  let selected = 0;
  const overlay = new FlightOverlay();
  overlay.render({ cells: [cell] }, () => selected++, 2, { x: 50, y: 50 });
  const hitZone = overlay.container.children.find(child => child.handlers.pointertap);
  assert.ok(hitZone);
  assert.equal(hitZone.hitArea.x, -50);
  assert.equal(hitZone.hitArea.y, -50);
  assert.equal(hitZone.hitArea.width, 100);
  assert.equal(hitZone.hitArea.height, 100);
  assert.equal(overlay.directionMarker.eventMode, 'none');

  overlay.setDirectionMarkerVisible(false);
  assert.equal(overlay.directionMarker.visible, false);
  overlay.setDirectionMarkerVisible(true);
  assert.equal(overlay.directionMarker.visible, true);

  let stopped = 0;
  let prevented = 0;
  const pointerDown = button => hitZone.handlers.pointerdown({
    button,
    stopPropagation: () => stopped++
  });
  const dispatchTap = button => hitZone.handlers.pointertap({
    button,
    stopPropagation: () => stopped++,
    preventDefault: () => prevented++
  });
  hitZone.handlers.pointerover({ nativeEvent: { clientX: 100, clientY: 100 } });
  assert.equal(tooltip.hidden, false);
  pointerDown(0);
  dispatchTap(0);
  assert.equal(tooltip.hidden, true);
  pointerDown(2);
  dispatchTap(2);

  assert.equal(selected, 1);
  assert.equal(stopped, 4);
  assert.equal(prevented, 2);
});

test('route tooltip follows the pointer and stays inside the viewport', () => {
  const tooltip = {
    hidden: true,
    innerHTML: '',
    offsetWidth: 200,
    offsetHeight: 80,
    style: {}
  };
  globalThis.document = {
    querySelector: selector =>
      selector === '#pf2e-flight-control-tooltip' ? tooltip : null
  };
  globalThis.window = { innerWidth: 800, innerHeight: 600 };

  const overlay = new FlightOverlay();
  overlay.showTooltip({
    direction: 'SE',
    remainingMovement: 0,
    cost: 30,
    elevation: 55,
    turns: 2,
    path: [{ x: 23, y: 21 }, { x: 24, y: 22 }]
  }, { nativeEvent: { clientX: 200, clientY: 100 } });

  assert.equal(tooltip.style.left, '214px');
  assert.equal(tooltip.style.top, '114px');

  overlay.positionTooltip({ nativeEvent: { clientX: 790, clientY: 590 } });
  assert.equal(tooltip.style.left, '576px');
  assert.equal(tooltip.style.top, '496px');
});
