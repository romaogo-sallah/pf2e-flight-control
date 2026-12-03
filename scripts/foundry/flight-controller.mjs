import {
  generateFoundryFan,
  canControlToken,
  getCellCenterPoint,
  getActorMaxFlySpeed,
  getGridDistanceFeet,
  isFlyMovementSelected,
  isTokenMovementBlocked,
  getTokenElevation,
  getTokenPixelCenter
} from './token-adapter.mjs';
import { changeSelectedSpeed, serializeFlightState, startFlyBudget } from '../core/flight-state.mjs';
import { getGalcLevelChangeTarget, waitForGalcLevelChange } from './galc-compat.mjs';
import { calculateFallDamage, getFallSurfaceOptions } from './fall-rules.mjs';
import { FLIGHT_POLICY } from '../core/flight-policy.mjs';

const MAX_UNDO_HISTORY = 5;

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

async function promptFallPlan(surfaces) {
  if (typeof globalThis.Dialog?.wait !== 'function') {
    throw new Error('The Foundry dialog API is unavailable; the fall was not started.');
  }
  const surfaceOptions = surfaces.map((surface, index) =>
    `<option value="${surface.elevation}"${index === 0 ? ' selected' : ''}>${escapeHtml(surface.label)}</option>`
  ).join('');
  const result = await globalThis.Dialog.wait({
    title: 'Fall',
    content: `<form>
      <div class="form-group">
        <label for="fc-fall-surface">Landing surface</label>
        <select id="fc-fall-surface" name="surfaceElevation">${surfaceOptions}</select>
      </div>
      <div class="form-group">
        <label for="fc-arrest-check">Arrest a Fall</label>
        <select id="fc-arrest-check" name="arrestStatistic">
          <option value="acrobatics" selected>Attempt Acrobatics (DC 15)</option>
          <option value="reflex">Attempt Reflex (DC 15)</option>
          <option value="">Do not attempt</option>
        </select>
      </div>
    </form>`,
    buttons: {
      fall: {
        label: 'Fall',
        callback: html => {
          const value = selector =>
            html?.querySelector?.(selector)?.value ?? html?.find?.(selector)?.val();
          return {
            surfaceElevation: Number(value('[name="surfaceElevation"]')),
            arrestStatistic: value('[name="arrestStatistic"]') ?? ''
          };
        }
      },
      cancel: { label: 'Cancel', callback: () => null }
    },
    default: 'fall',
    rejectClose: false
  });
  return result ?? null;
}

function getRemainingDurability(actor) {
  const hp = actor?.attributes?.hp ??
    actor?.system?.attributes?.hp ??
    actor?.hitPoints;
  const values = [hp?.value, hp?.temp, hp?.sp?.value].filter(Number.isFinite);
  return values.length > 0 ? values.reduce((total, value) => total + value, 0) : null;
}

function getUndoHistory(state) {
  if (Array.isArray(state.undoHistory)) {
    return state.undoHistory.filter(entry => entry && typeof entry === 'object');
  }
  return state.undo && typeof state.undo === 'object' ? [state.undo] : [];
}

export class FlightController {
  constructor({ token, state, overlay }) {
    this.token = token;
    this.state = state;
    this.overlay = overlay;
    this.submitting = false;
  }

  refresh() {
    const currentElevation = getTokenElevation(this.token);
    if (currentElevation !== this.state.elevation) {
      const targetFollowsCurrent = this.state.targetElevation === this.state.elevation;
      this.state = {
        ...this.state,
        elevation: currentElevation,
        targetElevation: targetFollowsCurrent ? currentElevation : this.state.targetElevation
      };
    }
    if (!this.state.active || !this.token) {
      this.overlay?.clear();
      return null;
    }
    if (getActorMaxFlySpeed(this.token.actor) <= 0 || !isFlyMovementSelected(this.token)) {
      this.state = { ...this.state, active: false };
      this.overlay?.clear();
      return null;
    }
    const fan = generateFoundryFan(this.token, this.state, step => {
      const adjacent = canvas?.grid?.isAdjacent?.(
        { i: step.from.y, j: step.from.x },
        { i: step.to.y, j: step.to.x }
      ) ?? true;
      return adjacent && !isTokenMovementBlocked(
        this.token,
        step.from,
        step.to,
        this.state.targetElevation
      );
    });
    this.overlay?.render(
      fan,
      cell => this.commitRoute(cell),
      this.state.heading,
      getTokenPixelCenter(this.token)
    );
    return fan;
  }

  setTargetElevation(value) {
    const grid = canvas?.scene?.grid?.distance ?? 5;
    const target = Math.round(Number(value) / grid) * grid;
    this.state = { ...this.state, targetElevation: Number.isFinite(target) ? target : this.state.targetElevation };
    return this.refresh();
  }

  setSpeed(value) {
    const max = getActorMaxFlySpeed(this.token.actor);
    this.state = changeSelectedSpeed(this.state, value, max);
    return this.refresh();
  }

  canSetHeading(heading) {
    if (!Number.isInteger(heading) || heading < 0 || heading > 7) return false;
    if (heading === this.state.heading) return true;
    if (this.state.stopped || !(this.state.spentThisFly > 0)) return true;

    const clockwise = (heading - this.state.heading + 8) % 8;
    const angle = Math.min(clockwise, 8 - clockwise) * 45;
    const allowance = this.state.maneuverAllowance ?? 1;
    return angle <= FLIGHT_POLICY.manualHeadingMaxAngle &&
      this.state.maneuverAllowanceUsed < allowance;
  }

  setHeading(heading) {
    if (!Number.isInteger(heading) || heading < 0 || heading > 7 ||
        !this.canSetHeading(heading) || !canControlToken(this.token)) return false;
    const spendsManeuver = heading !== this.state.heading &&
      !this.state.stopped && this.state.spentThisFly > 0;
    this.state = {
      ...this.state,
      heading,
      distanceSinceTurn: spendsManeuver ? 0 : this.state.distanceSinceTurn,
      turnSide: spendsManeuver ? 0 : this.state.turnSide,
      maneuverAllowanceUsed: this.state.maneuverAllowanceUsed +
        (spendsManeuver ? FLIGHT_POLICY.manualHeadingChangeCost : 0)
    };
    this.persist();
    return this.refresh();
  }

  startNewFly() {
    if (!canControlToken(this.token)) return null;
    const max = getActorMaxFlySpeed(this.token.actor);
    if (max <= 0 || !isFlyMovementSelected(this.token)) {
      this.state = { ...this.state, active: false };
      this.overlay?.clear();
      return null;
    }
    this.state = startFlyBudget(this.state, max);
    return this.refresh();
  }

  reverse() {
    if (this.state.maneuverAllowanceUsed >= this.state.maneuverAllowance) return false;
    if (!canControlToken(this.token)) return false;
    this.state = {
      ...this.state,
      active: true,
      stopped: false,
      heading: (this.state.heading + 4) % 8,
      distanceSinceTurn: 0,
      maneuverAllowanceUsed: this.state.maneuverAllowanceUsed + FLIGHT_POLICY.reverseManeuverCost
    };
    this.refresh();
    this.persist();
    return true;
  }

  hover() {
    this.state = {
      ...this.state,
      active: false,
      stopped: true,
      remainingMovement: 0
    };
    this.overlay?.clear();
    this.persist();
  }

  async fall(event) {
    if (this.submitting || !canControlToken(this.token)) return false;
    this.submitting = true;
    try {
      if (!getGridDistanceFeet()) {
        ui.notifications.warn('Falling requires a square grid measured in feet.');
        return false;
      }
      const document = this.token.document;
      const currentElevation = getTokenElevation(this.token);
      const surfaces = getFallSurfaceOptions(
        document.parent ?? canvas?.scene,
        currentElevation
      );
      if (surfaces.length === 0) {
        ui.notifications.warn('No lower surface zone is defined below this token.');
        return false;
      }
      const plan = await promptFallPlan(surfaces);
      if (!plan) return false;
      const surfaceElevation = surfaces.find(surface =>
        surface.elevation === plan.surfaceElevation)?.elevation;
      if (!Number.isFinite(surfaceElevation)) {
        throw new Error('The selected fall surface is invalid; the fall was not started.');
      }
      if (!['', 'acrobatics', 'reflex'].includes(plan.arrestStatistic)) {
        throw new Error('The selected Arrest a Fall check is invalid; the fall was not started.');
      }

      const actor = this.token.actor;
      const result = calculateFallDamage(actor, currentElevation - surfaceElevation);
      const DamageRoll = globalThis.CONFIG?.Dice?.rolls?.find(roll => roll.name === 'DamageRoll');
      if (result.damage > 0 &&
          (typeof DamageRoll !== 'function' ||
           typeof actor.applyDamage !== 'function' ||
           typeof globalThis.ChatMessage?.getSpeaker !== 'function' ||
           typeof actor.toggleCondition !== 'function')) {
        throw new Error('PF2e damage or condition automation is unavailable; the fall was not started.');
      }

      let arrested = false;
      if (plan.arrestStatistic) {
        const arrestAction = globalThis.game?.pf2e?.actions?.get?.('arrest-a-fall');
        if (typeof arrestAction?.use !== 'function') {
          throw new Error('PF2e Arrest a Fall automation is unavailable; the fall was not started.');
        }
        const checks = await arrestAction.use({
          actors: [actor],
          event,
          statistic: plan.arrestStatistic
        });
        arrested = checks.some(check =>
          check.outcome === 'success' || check.outcome === 'criticalSuccess');
      }

      const damageRoll = !arrested && result.damage > 0
        ? await new DamageRoll(`${result.damage}[bludgeoning]`).evaluate()
        : null;
      const targetLevel = getGalcLevelChangeTarget(document, surfaceElevation);
      await document.update({ elevation: surfaceElevation });
      const galcChanged = !targetLevel ||
        await waitForGalcLevelChange(document, targetLevel);
      this.state = {
        ...this.state,
        active: false,
        stopped: true,
        elevation: surfaceElevation,
        targetElevation: surfaceElevation,
        remainingMovement: 0,
        spentThisFly: this.state.selectedSpeed,
        undo: null,
        undoHistory: []
      };
      await this.persist();
      this.overlay?.clear();

      if (damageRoll) {
        const durabilityBefore = getRemainingDurability(actor);
        const speaker = globalThis.ChatMessage.getSpeaker({
          actor,
          token: this.token
        });
        await damageRoll.toMessage({
          speaker,
          flavor: `Falling damage (${result.adjustedDistance} ft after fall reductions)`,
          flags: { pf2e: { suppressDamageButtons: true } }
        });
        await actor.applyDamage({
          damage: damageRoll,
          token: this.token,
          rollOptions: new Set(['fall-damage'])
        });
        const durabilityAfter = getRemainingDurability(actor);
        if (durabilityBefore !== null && durabilityAfter !== null &&
            durabilityAfter < durabilityBefore) {
          await actor.toggleCondition('prone', { active: true });
        }
      }

      if (!galcChanged) {
        console.error(`PF2e Flight Control: GALC did not change ${document.name}'s level after the fall`);
        ui.notifications.error('GALC did not change the token level after the fall.');
      }
      this.hud?.render();
      return galcChanged;
    } finally {
      this.submitting = false;
    }
  }

  async commitRoute(cell) {
    if (this.submitting) return false;
    if (!canControlToken(this.token)) return false;
    if (!cell?.path?.length) return false;
    this.submitting = true;
    try {
      const document = this.token.document;
      const priorState = serializeFlightState(this.state);
      delete priorState.undo;
      delete priorState.undoHistory;
      const prior = {
        ...priorState,
        tokenPosition: {
          x: document.x,
          y: document.y,
          elevation: document.elevation
        }
      };
      for (const step of cell.path) {
        const point = getCellCenterPoint(step);
        const targetLevel = getGalcLevelChangeTarget(document, step.elevation);
        await document.update({
          x: point.x - this.token.document.width * canvas.grid.size / 2,
          y: point.y - this.token.document.height * canvas.grid.size / 2,
          elevation: step.elevation
        });
        if (targetLevel && !await waitForGalcLevelChange(document, targetLevel)) {
          const remainingMovement = step.remaining;
          this.state = {
            ...this.state,
            active: false,
            elevation: step.elevation,
            targetElevation: step.elevation,
            heading: step.heading,
            remainingMovement,
            spentThisFly: this.state.selectedSpeed - remainingMovement,
            distanceSinceTurn: 0,
            diagonalParity: 0,
            turnSide: 0,
            undo: null,
            undoHistory: []
          };
          await this.persist();
          this.overlay?.clear();
          this.hud?.render();
          console.error(`PF2e Flight Control: GALC did not change ${document.name}'s level to ${targetLevel}`);
          ui.notifications.error(`GALC did not change ${document.name}'s level; the flight route was stopped.`);
          return false;
        }
      }
      this.state = {
        ...this.state,
        elevation: cell.elevation,
        targetElevation: cell.elevation,
        heading: cell.heading,
        remainingMovement: cell.remainingMovement,
        spentThisFly: this.state.selectedSpeed - cell.remainingMovement,
        distanceSinceTurn: cell.distanceSinceTurn,
        diagonalParity: cell.diagonalParity,
        turnSide: cell.turnSide,
        undo: prior,
        undoHistory: [...getUndoHistory(this.state), prior].slice(-MAX_UNDO_HISTORY)
      };
      await this.persist();
      return this.refresh();
    } finally {
      this.submitting = false;
    }
  }

  async undo() {
    const history = getUndoHistory(this.state);
    if (!history.length || !canControlToken(this.token)) return false;
    const undo = serializeFlightState(history[history.length - 1]);
    const tokenPosition = undo.tokenPosition;
    delete undo.tokenPosition;
    delete undo.undo;
    delete undo.undoHistory;
    const remainingHistory = history.slice(0, -1);
    const document = this.token.document;
    if (tokenPosition && [tokenPosition.x, tokenPosition.y, tokenPosition.elevation]
      .every(Number.isFinite)) {
      const targetLevel = getGalcLevelChangeTarget(document, tokenPosition.elevation);
      await document.update({
        x: tokenPosition.x,
        y: tokenPosition.y,
        elevation: tokenPosition.elevation
      });
      if (targetLevel && !await waitForGalcLevelChange(document, targetLevel)) {
        this.state = {
          ...undo,
          active: false,
          undo: remainingHistory[remainingHistory.length - 1] ?? null,
          undoHistory: remainingHistory
        };
        await this.persist();
        this.overlay?.clear();
        this.hud?.render();
        console.error(`PF2e Flight Control: GALC did not change ${document.name}'s level to ${targetLevel}`);
        ui.notifications.error(`GALC did not change ${document.name}'s level; the undo was stopped.`);
        return false;
      }
    }
    this.state = {
      ...undo,
      undo: remainingHistory[remainingHistory.length - 1] ?? null,
      undoHistory: remainingHistory
    };
    await this.persist();
    return this.refresh();
  }

  async persist() {
    if (!this.token?.document) return;
    await this.token.document.setFlag('pf2e-flight-control', 'flightState', serializeFlightState(this.state));
  }
}
