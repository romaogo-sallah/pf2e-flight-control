import { generateFoundryFan, canControlToken } from './token-adapter.mjs';
import { changeSelectedSpeed, serializeFlightState, startFlyBudget } from '../core/flight-state.mjs';
import { getActorMaxFlySpeed } from './token-adapter.mjs';
import { FLIGHT_POLICY } from '../core/flight-policy.mjs';

export class FlightController {
  constructor({ token, state, overlay }) {
    this.token = token;
    this.state = state;
    this.overlay = overlay;
    this.submitting = false;
  }

  refresh() {
    if (!this.state.active || !this.token) {
      this.overlay?.clear();
      return null;
    }
    const fan = generateFoundryFan(this.token, this.state, step => {
      return canvas?.grid?.isAdjacent?.(step.from, step.to) ?? true;
    });
    this.overlay?.render(
      fan,
      cell => this.commitRoute(cell),
      this.state.heading,
      this.token.center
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
    this.state = startFlyBudget(this.state, max);
    return this.refresh();
  }

  reverse() {
    if (this.state.maneuverAllowanceUsed >= this.state.maneuverAllowance) return false;
    if (!canControlToken(this.token)) return false;
    this.state = {
      ...this.state,
      active: false,
      heading: (this.state.heading + 4) % 8,
      distanceSinceTurn: 0,
      maneuverAllowanceUsed: this.state.maneuverAllowanceUsed + FLIGHT_POLICY.reverseManeuverCost
    };
    this.overlay?.clear();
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

  async commitRoute(cell) {
    if (this.submitting) return false;
    if (!canControlToken(this.token)) return false;
    if (!cell?.path?.length) return false;
    this.submitting = true;
    try {
      const prior = serializeFlightState(this.state);
      for (const step of cell.path) {
        const point = canvas.grid.getCenterPoint({ i: step.x, j: step.y });
        await this.token.document.update({
          x: point.x - this.token.document.width * canvas.grid.size / 2,
          y: point.y - this.token.document.height * canvas.grid.size / 2,
          elevation: step.elevation
        });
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
        undo: prior
      };
      await this.persist();
      return this.refresh();
    } finally {
      this.submitting = false;
    }
  }

  undo() {
    if (!this.state.undo || !canControlToken(this.token)) return false;
    const undo = serializeFlightState(this.state.undo);
    this.state = { ...undo, undo: null };
    this.persist();
    return this.refresh();
  }

  async persist() {
    if (!this.token?.document) return;
    await this.token.document.setFlag('pf2e-flight-control', 'flightState', serializeFlightState(this.state));
  }
}
