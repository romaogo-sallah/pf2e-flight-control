import { DIRECTIONS } from '../core/flight-fan.mjs';
import { FLIGHT_POLICY } from '../core/flight-policy.mjs';
import { getActorMaxFlySpeed } from './token-adapter.mjs';

const MODULE_ID = 'pf2e-flight-control';
const WINDOW_POSITION_SETTING = 'windowPosition';

export class FlightHud {
  constructor(controller) {
    this.controller = controller;
    this.element = null;
    this.isOpen = true;
    this.isMinimized = false;
    this.positionRestored = false;
    this.dragCleanup = null;
  }

  render() {
    if (!this.element) this.element = this.createElement();
    const state = this.controller.state;
    this.element.hidden = !this.isOpen;
    if (this.isOpen && !this.positionRestored) {
      this.restorePosition(this.element);
      this.positionRestored = true;
    }
    this.element.classList.toggle('is-minimized', this.isMinimized);
    this.updateMinimizeButton();
    const headingSelector = this.element.querySelector('.fc-heading');
    headingSelector.value = String(state.heading);
    for (const option of headingSelector.options) {
      option.disabled = !this.controller.canSetHeading(Number(option.value));
    }
    this.element.querySelector('.fc-max-speed').textContent =
      `${getActorMaxFlySpeed(this.controller.token.actor)} ft`;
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
      <header class="fc-titlebar">
        <strong>FLIGHT CONTROL</strong>
        <label>COURSE
          <select class="fc-heading" aria-label="Flight course"
            title="Mid-flight changes of up to 90 degrees use one Maneuver in Flight allowance.">
            ${DIRECTIONS.map((direction, heading) =>
    `<option value="${heading}">${direction.arrow} ${direction.name}</option>`).join('')}
          </select>
        </label>
        <div class="fc-window-actions">
          <button type="button" class="fc-minimize" aria-label="Minimize" title="Minimize">−</button>
          <button type="button" class="fc-close" aria-label="Close" title="Close">×</button>
        </div>
      </header>
      <div class="fc-content">
        <div class="fc-grid">
          <label>SPEED (max <span class="fc-max-speed"></span>)</label>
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
        </footer>
      </div>`;
    root.querySelectorAll('[data-action]').forEach(button => {
      button.addEventListener('click', event => this.onAction(event.currentTarget.dataset.action));
    });
    root.querySelector('.fc-minimize').addEventListener('click', () => this.toggleMinimized());
    root.querySelector('.fc-close').addEventListener('click', () => this.close());
    root.querySelector('.fc-heading').addEventListener('change', event => {
      this.controller.setHeading(Number(event.currentTarget.value));
      this.render();
    });
    document.body.appendChild(root);
    this.enableDragging(root);
    return root;
  }

  open() {
    this.isOpen = true;
    this.isMinimized = false;
    this.controller.overlay?.setDirectionMarkerVisible(true);
    this.render();
  }

  close() {
    this.isOpen = false;
    this.controller.overlay?.setDirectionMarkerVisible(false);
    if (this.element) this.element.hidden = true;
  }

  toggleMinimized() {
    this.isMinimized = !this.isMinimized;
    this.element?.classList.toggle('is-minimized', this.isMinimized);
    this.updateMinimizeButton();
  }

  updateMinimizeButton() {
    if (!this.element) return;
    const button = this.element.querySelector('.fc-minimize');
    button.textContent = this.isMinimized ? '□' : '−';
    button.title = this.isMinimized ? 'Restore' : 'Minimize';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-expanded', String(!this.isMinimized));
  }

  enableDragging(root) {
    const titlebar = root.querySelector('.fc-titlebar');
    titlebar.addEventListener('pointerdown', event => {
      if (event.button !== 0 || event.target.closest?.('button, select, input')) return;
      const rect = root.getBoundingClientRect();
      const origin = { x: rect.left, y: rect.top };
      const pointer = { x: event.clientX, y: event.clientY };
      root.style.left = `${origin.x}px`;
      root.style.top = `${origin.y}px`;
      root.style.bottom = 'auto';
      event.preventDefault();

      const move = moveEvent => {
        const maxLeft = Math.max(0, window.innerWidth - root.offsetWidth);
        const maxTop = Math.max(0, window.innerHeight - root.offsetHeight);
        root.style.left = `${Math.max(0, Math.min(maxLeft, origin.x + moveEvent.clientX - pointer.x))}px`;
        root.style.top = `${Math.max(0, Math.min(maxTop, origin.y + moveEvent.clientY - pointer.y))}px`;
      };
      const cleanup = async () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', cleanup);
        window.removeEventListener('pointercancel', cleanup);
        this.dragCleanup = null;
        await this.persistPosition(root);
      };
      this.dragCleanup?.();
      this.dragCleanup = cleanup;
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', cleanup, { once: true });
      window.addEventListener('pointercancel', cleanup, { once: true });
    });
  }

  restorePosition(root) {
    const position = globalThis.game?.settings?.get?.(MODULE_ID, WINDOW_POSITION_SETTING);
    if (!Number.isFinite(position?.left) || !Number.isFinite(position?.top)) return;
    const maxLeft = Math.max(0, window.innerWidth - root.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - root.offsetHeight);
    root.style.left = `${Math.max(0, Math.min(maxLeft, position.left))}px`;
    root.style.top = `${Math.max(0, Math.min(maxTop, position.top))}px`;
    root.style.bottom = 'auto';
  }

  async persistPosition(root) {
    const settings = globalThis.game?.settings;
    if (typeof settings?.set !== 'function') return;
    const position = {
      left: Number.parseFloat(root.style.left),
      top: Number.parseFloat(root.style.top)
    };
    if (!Number.isFinite(position.left) || !Number.isFinite(position.top)) return;
    try {
      await settings.set(MODULE_ID, WINDOW_POSITION_SETTING, position);
    } catch (error) {
      console.error('PF2e Flight Control: unable to save the window position.', error);
      globalThis.ui?.notifications?.error?.('Unable to save the Flight Control window position.');
    }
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
    this.dragCleanup?.();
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
