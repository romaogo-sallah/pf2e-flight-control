import { FlightOverlay } from './foundry/flight-overlay.mjs';
import { FlightController } from './foundry/flight-controller.mjs';
import { FlightHud } from './foundry/flight-hud.mjs';
import { createFlightState, startFlyBudget } from './core/flight-state.mjs';
import { getManeuverAllowance } from './core/flight-policy.mjs';
import { getActorMaxFlySpeed } from './foundry/token-adapter.mjs';

const flightControls = new Map();
let selectedOverlay = null;

function getSelectedToken() {
  return canvas?.tokens?.controlled?.[0] ?? null;
}

function syncSelectedToken() {
  const token = getSelectedToken();
  selectedOverlay?.destroy();
  selectedOverlay = new FlightOverlay();

  for (const controller of flightControls.values()) {
    if (controller.hud?.element) controller.hud.element.hidden = true;
  }
  if (!token?.actor) return;
  let state = createFlightState(token, getActorMaxFlySpeed(token.actor));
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
    controller.state.maneuverAllowance = state.maneuverAllowance;
  }

  let hud = controller.hud;
  if (!hud) {
    hud = new FlightHud(controller);
    controller.hud = hud;
  }
  hud.render();
  controller.refresh();
}

Hooks.once('init', () => {
  game.settings.register('pf2e-flight-control', 'enabled', {
    name: 'Enable Flight Control',
    hint: 'Show a flight movement fan for selected controlled tokens.',
    scope: 'client',
    config: true,
    type: Boolean,
    default: true
  });
});

Hooks.once('ready', () => {
  Hooks.on('controlToken', () => syncSelectedToken());
  Hooks.on('updateToken', (document) => {
    const token = canvas?.tokens?.controlled?.find(controlled => controlled.document.uuid === document.uuid);
    const controller = token ? flightControls.get(token.document.uuid) : null;
    if (controller && !controller.submitting) {
      controller.refresh();
      controller.hud?.render();
    }
  });
  Hooks.on('canvasReady', () => syncSelectedToken());
  Hooks.on('canvasTearDown', () => {
    selectedOverlay?.destroy();
    selectedOverlay = null;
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
