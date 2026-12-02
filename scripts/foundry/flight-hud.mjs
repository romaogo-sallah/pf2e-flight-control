import { DIRECTIONS } from '../core/flight-fan.mjs';
import { FLIGHT_POLICY } from '../core/flight-policy.mjs';

export class FlightHud {
  constructor(controller) {
    this.controller = controller;
    this.element = null;
  }

  render() {
    if (!this.element) this.element = this.createElement();
    const state = this.controller.state;
    this.element.hidden = false;
    const headingSelector = this.element.querySelector('.fc-heading');
    headingSelector.value = String(state.heading);
    for (const option of headingSelector.options) {
      option.disabled = !this.controller.canSetHeading(Number(option.value));
    }
    this.element.querySelector('.fc-speed').textContent = `${state.selectedSpeed} ft`;
    this.element.querySelector('.fc-altitude').textContent =
      `${state.targetElevation} ft (current ${state.elevation} ft)`;
    this.element.querySelector('.fc-remaining').textContent =
      `Remaining ${state.remainingMovement} / ${state.selectedSpeed} ft`;
    const maneuverAllowance = state.maneuverAllowance ?? 1;
    this.element.querySelector('.fc-maneuvers').textContent =
      `Maneuvers ${maneuverAllowance - state.maneuverAllowanceUsed}/${maneuverAllowance}`;
    this.element.querySelector('[data-action="reverse"]').disabled =
      state.maneuverAllowanceUsed >= maneuverAllowance;
  }

  createElement() {
    const root = document.createElement('section');
    root.id = 'pf2e-flight-control';
    root.className = 'pf2e-flight-control';
    root.hidden = true;
    root.innerHTML = `
      <header>
        <strong>FLIGHT CONTROL</strong>
        <label>COURSE
          <select class="fc-heading" aria-label="Flight course"
            title="Mid-flight changes of up to 90 degrees use one Maneuver in Flight allowance.">
            ${DIRECTIONS.map((direction, heading) =>
    `<option value="${heading}">${direction.arrow} ${direction.name}</option>`).join('')}
          </select>
        </label>
      </header>
      <div class="fc-grid">
        <label>SPEED (max ${this.controller.state.selectedSpeed})</label>
        <label>TARGET ALT (current <span class="fc-current-alt">${this.controller.state.elevation}</span>)</label>
        <div>
          <button type="button" data-action="speed-down" title="Decrease speed">−</button>
          <span class="fc-speed"></span>
          <button type="button" data-action="speed-up" title="Increase speed">+</button>
        </div>
        <div>
          <button type="button" data-action="alt-down" title="Decrease target altitude">↓</button>
          <span class="fc-altitude"></span>
          <button type="button" data-action="alt-up" title="Increase target altitude">↑</button>
        </div>
      </div>
      <div class="fc-remaining"></div>
      <footer>
        <span class="fc-maneuvers"></span>
        <button type="button" data-action="start">Start Fly</button>
        <button type="button" data-action="reverse" title="Provisional 180-degree maneuver">180°</button>
        <button type="button" data-action="hover">Hover</button>
        <button type="button" data-action="land" title="GM-confirmed landing target">Land</button>
        <button type="button" data-action="undo">Undo</button>
        <button type="button" data-action="exit">Exit</button>
      </footer>`;
    root.querySelectorAll('button').forEach(button => {
      button.addEventListener('click', event => this.onAction(event.currentTarget.dataset.action));
    });
    root.querySelector('.fc-heading').addEventListener('change', event => {
      this.controller.setHeading(Number(event.currentTarget.value));
      this.render();
    });
    document.body.appendChild(root);
    return root;
  }

  onAction(action) {
    const state = this.controller.state;
    if (action === 'start') this.controller.startNewFly();
    if (action === 'speed-down') this.controller.setSpeed(state.selectedSpeed - FLIGHT_POLICY.speedIncrement);
    if (action === 'speed-up') this.controller.setSpeed(state.selectedSpeed + FLIGHT_POLICY.speedIncrement);
    if (action === 'alt-down') this.controller.setTargetElevation(state.targetElevation - FLIGHT_POLICY.altitudeIncrement);
    if (action === 'alt-up') this.controller.setTargetElevation(state.targetElevation + FLIGHT_POLICY.altitudeIncrement);
    if (action === 'reverse') this.controller.reverse();
    if (action === 'hover') this.controller.hover();
    if (action === 'land') this.controller.setTargetElevation(getGroundAltitude(state.elevation));
    if (action === 'undo') this.controller.undo();
    if (action === 'exit') {
      state.active = false;
      this.controller.persist();
      this.controller.refresh();
    }
    this.render();
  }

  destroy() {
    this.element?.remove();
    this.element = null;
  }
}

function getGroundAltitude(currentElevation) {
  const result = window.prompt(
    'Enter a GM-confirmed ground elevation in feet; current elevation is ' + currentElevation
  );
  if (result === null || result.trim() === '') return currentElevation;
  const value = Number(result);
  return Number.isFinite(value) ? value : currentElevation;
}
