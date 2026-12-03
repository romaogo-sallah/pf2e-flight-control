import { FlightOverlay } from './foundry/flight-overlay.mjs';
import { FlightController } from './foundry/flight-controller.mjs';
import { FlightHud } from './foundry/flight-hud.mjs';
import { createFlightState, limitFlightSpeed } from './core/flight-state.mjs';
import { getManeuverAllowance } from './core/flight-policy.mjs';
import {
  getActorMaxFlySpeed,
  getTokenElevation,
  getTokenGridPosition,
  getTokenPixelCenter,
  isFlyMovementSelected
} from './foundry/token-adapter.mjs';

const flightControls = new Map();
let selectedOverlay = null;
const queuedRefreshes = new Set();
const lastRenderedPositions = new Map();

function getSelectedToken() {
  return canvas?.tokens?.controlled?.[0] ?? null;
}

function openSelectedFlightControl() {
  const token = getSelectedToken();
  if (!token?.actor) {
    ui.notifications.warn('Control a token to open Flight Control.');
    return;
  }
  const maxFlySpeed = getActorMaxFlySpeed(token.actor);
  if (maxFlySpeed <= 0) {
    ui.notifications.warn('Flight Control requires a token with a fly speed.');
    return;
  }
  if (!isFlyMovementSelected(token)) {
    ui.notifications.warn('Select Fly as the token movement mode to use Flight Control.');
    return;
  }
  if (!flightControls.get(token.document.uuid)?.hud) syncSelectedToken();
  flightControls.get(token.document.uuid)?.hud?.open();
}

function addFlightControlTool(controls) {
  const tokenControls = Array.isArray(controls)
    ? controls.find(group => ['token', 'tokens'].includes(group.name))
    : controls.tokens ?? controls.token;
  if (!tokenControls) return;
  const name = 'pf2e-flight-control';
  const onChange = () => openSelectedFlightControl();
  const tool = {
    name,
    title: 'Flight Control',
    icon: 'fa-solid fa-feather-pointed',
    order: 99,
    button: true,
    control: true,
    onChange,
    onClick: onChange
  };
  if (Array.isArray(tokenControls.tools)) {
    if (!tokenControls.tools.some(existing => existing.name === name)) tokenControls.tools.push(tool);
  } else {
    tokenControls.tools ??= {};
    tokenControls.tools[name] = tool;
  }
}

function syncSelectedToken() {
  const token = getSelectedToken();
  selectedOverlay?.destroy();
  selectedOverlay = new FlightOverlay();

  for (const controller of flightControls.values()) {
    if (controller.hud?.element) controller.hud.element.hidden = true;
  }
  if (!token?.actor) return;
  const maxFlySpeed = getActorMaxFlySpeed(token.actor);
  if (maxFlySpeed <= 0 || !isFlyMovementSelected(token)) {
    const controller = flightControls.get(token.document.uuid);
    if (controller) {
      controller.token = token;
      controller.overlay = selectedOverlay;
      controller.state = { ...controller.state, active: false };
      controller.overlay.clear();
    }
    return;
  }
  const state = createFlightState(token, maxFlySpeed);
  state.maneuverAllowance = getManeuverAllowance(token.actor);
  if (!state.maneuverAllowanceUsed) state.maneuverAllowanceUsed = 0;
  if (!flightControls.has(token.document.uuid)) {
    flightControls.set(token.document.uuid, new FlightController({
      token,
      state,
      overlay: selectedOverlay
    }));
  }
  const controller = flightControls.get(token.document.uuid);
  controller.token = token;
  controller.overlay = selectedOverlay;
  if (!controller.hud) {
    controller.state = state;
  } else {
    controller.state = limitFlightSpeed(controller.state, maxFlySpeed);
    controller.state.maneuverAllowance = state.maneuverAllowance;
  }

  let hud = controller.hud;
  if (!hud) {
    hud = new FlightHud(controller);
    controller.hud = hud;
  }
  controller.overlay?.setDirectionMarkerVisible(hud.isOpen);
  const position = getTokenGridPosition(token);
  if (position) {
    lastRenderedPositions.set(
      token.document.uuid,
      `${position.x},${position.y},${getTokenElevation(token)},${token.document.level ?? ''}`
    );
  }
  controller.refresh();
  hud.render();
}

function scheduleSelectedTokenRefresh(documentId) {
  if (queuedRefreshes.has(documentId)) return;
  queuedRefreshes.add(documentId);
  requestAnimationFrame(() => {
    queuedRefreshes.delete(documentId);
    const token = canvas?.tokens?.controlled?.find(controlled =>
      controlled.document.id === documentId);
    if (!token) return;
    const controller = flightControls.get(token.document.uuid);
    if (!controller || controller.submitting) return;
    controller.token = token;
    const position = getTokenGridPosition(token);
    const positionKey = position
      ? `${position.x},${position.y},${getTokenElevation(token)},${token.document.level ?? ''}`
      : null;
    const previousPosition = lastRenderedPositions.get(token.document.uuid);
    if (positionKey && positionKey !== previousPosition) {
      lastRenderedPositions.set(token.document.uuid, positionKey);
      controller.refresh();
      controller.hud?.render();
    } else {
      controller.overlay?.updateDirectionMarker(
        getTokenPixelCenter(token),
        controller.state.heading
      );
    }
  });
}

Hooks.on('getSceneControlButtons', addFlightControlTool);

Hooks.once('init', () => {
  game.settings.register('pf2e-flight-control', 'enabled', {
    name: 'Enable Flight Control',
    hint: 'Show a flight movement fan for selected controlled tokens.',
    scope: 'client',
    config: true,
    type: Boolean,
    default: true
  });
  game.settings.register('pf2e-flight-control', 'windowPosition', {
    name: 'Flight Control window position',
    scope: 'client',
    config: false,
    type: Object,
    default: { left: null, top: null }
  });
});

Hooks.once('ready', () => {
  Hooks.on('controlToken', () => syncSelectedToken());
  Hooks.on('updateToken', (document, changes) => {
    const movementModeChanged = Object.prototype.hasOwnProperty.call(changes ?? {}, 'movementAction');
    const tokenIsControlled = canvas?.tokens?.controlled?.some(
      controlled => controlled.document.id === document.id
    );
    if (movementModeChanged && tokenIsControlled) syncSelectedToken();
    scheduleSelectedTokenRefresh(document.id);
  });
  Hooks.on('refreshToken', token => {
    const document = token?.document ?? token;
    if (document?.id) scheduleSelectedTokenRefresh(document.id);
  });
  Hooks.on('canvasReady', () => syncSelectedToken());
  Hooks.on('canvasTearDown', () => {
    selectedOverlay?.destroy();
    selectedOverlay = null;
    queuedRefreshes.clear();
    lastRenderedPositions.clear();
  });
  syncSelectedToken();

  document.querySelector('#pf2e-flight-control-tooltip')?.remove();
  const tooltip = document.createElement('div');
  tooltip.id = 'pf2e-flight-control-tooltip';
  tooltip.className = 'pf2e-flight-control-tooltip';
  tooltip.hidden = true;
  document.body.appendChild(tooltip);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      const token = getSelectedToken();
      if (!token) return;
      const controller = flightControls.get(token.document.uuid);
      if (controller) {
        controller.state.active = false;
        controller.refresh();
        controller.hud?.render();
      }
    }
  });
});
