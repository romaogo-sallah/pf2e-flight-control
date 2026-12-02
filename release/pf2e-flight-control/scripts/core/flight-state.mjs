export function createFlightState(token, actorMaxSpeed = 60) {
  const flags = token?.document?.getFlag?.('pf2e-flight-control', 'flightState') ??
    token?.document?.flags?.['pf2e-flight-control']?.flightState;
  if (flags) {
    const restored = deserializeFlightState(flags);
    if (restored) return restored;
  }

  return {
    active: false,
    stopped: false,
    elevation: Number(token?.document?.elevation ?? token?.elevation ?? 0),
    selectedSpeed: actorMaxSpeed,
    remainingMovement: actorMaxSpeed,
    spentThisFly: 0,
    heading: 2,
    targetElevation: Number(token?.document?.elevation ?? token?.elevation ?? 0),
    distanceSinceTurn: 0,
    diagonalParity: 0,
    turnSide: 0,
    maneuverAllowance: 1,
    maneuverAllowanceUsed: 0,
    undo: null
  };
}

export function serializeFlightState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function deserializeFlightState(value) {
  if (!value || typeof value !== 'object') return null;
  if (!['active', 'stopped', 'elevation', 'selectedSpeed', 'remainingMovement',
    'heading', 'targetElevation', 'distanceSinceTurn', 'diagonalParity'].every(k => k in value)) {
    return null;
  }
  return serializeFlightState(value);
}

export function startFlyBudget(state, maxSpeed) {
  const selectedSpeed = Math.min(maxSpeed, state.selectedSpeed);
  return {
    ...state,
    active: true,
    stopped: false,
    selectedSpeed,
    remainingMovement: selectedSpeed,
    spentThisFly: 0,
    diagonalParity: 0
  };
}

export function changeSelectedSpeed(state, nextSpeed, maxSpeed) {
  const speed = Math.max(state.spentThisFly, Math.min(maxSpeed, nextSpeed));
  return {
    ...state,
    selectedSpeed: speed,
    remainingMovement: Math.max(0, speed - state.spentThisFly)
  };
}
