const DIRECTIONS = [
  { x: 0, y: -1, name: 'N', arrow: '↑' },
  { x: 1, y: -1, name: 'NE', arrow: '↗' },
  { x: 1, y: 0, name: 'E', arrow: '→' },
  { x: 1, y: 1, name: 'SE', arrow: '↘' },
  { x: 0, y: 1, name: 'S', arrow: '↓' },
  { x: -1, y: 1, name: 'SW', arrow: '↙' },
  { x: -1, y: 0, name: 'W', arrow: '←' },
  { x: -1, y: -1, name: 'NW', arrow: '↖' }
];

function turnDistanceForSpeed(speed) {
  return 5 + Math.floor(speed / 30) * 5;
}

function turnOptionsForSpeed(speed) {
  return speed <= 20 ? [-2, -1, 0, 1, 2] : [-1, 0, 1];
}

function arrowRotationForRelativeTurn(relativeTurn, fanHeading) {
  if (!Number.isInteger(relativeTurn) || relativeTurn < 0 || relativeTurn > 7 ||
      !Number.isInteger(fanHeading) || fanHeading < 0 || fanHeading > 7) {
    throw new RangeError('Invalid relative turn or fan heading');
  }
  return ((fanHeading + relativeTurn) % 8) * Math.PI / 4;
}

function generateFlightFan({
  x = 0,
  y = 0,
  heading = 2,
  currentSpeed = 60,
  remainingMovement = currentSpeed,
  distanceSinceTurn = 0,
  diagonalParity = 0,
  gridDistance = 5,
  elevation = 60,
  targetElevation = elevation,
  validateStep = null
} = {}) {
  const turnDistance = turnDistanceForSpeed(currentSpeed);
  const turnOptions = turnOptionsForSpeed(currentSpeed);
  if (!Number.isFinite(currentSpeed) || currentSpeed < 0 ||
      !Number.isFinite(remainingMovement) || remainingMovement < 0 ||
      gridDistance <= 0 || !Number.isFinite(gridDistance) ||
      !Number.isInteger(heading) || heading < 0 || heading > 7 ||
      !Number.isFinite(elevation) || !Number.isFinite(targetElevation) ||
      (targetElevation - elevation) % gridDistance !== 0) {
    throw new RangeError('Invalid flight state or elevation not aligned to grid');
  }

  const cells = new Map();
  const visited = new Set();

  function saveState(state) {
    if (!state.path.length || state.elevation !== targetElevation) return;
    if (state.x === x && state.y === y) return;
    const key = `${state.x},${state.y}`;
    const destination = {
      x: state.x, y: state.y, elevation: state.elevation, heading: state.heading,
      currentSpeed, instantaneousSpeed: state.instantaneousSpeed,
      direction: DIRECTIONS[state.heading].name,
      arrow: DIRECTIONS[state.heading].arrow,
      rotation: state.heading * 45,
      cost: remainingMovement - state.remaining,
      remainingMovement: state.remaining,
      distanceSinceTurn: state.distanceSinceTurn,
      diagonalParity: state.diagonalParity,
      turnSide: state.turnSide,
      turns: state.turns,
      path: state.path
    };
    if (!cells.has(key)) cells.set(key, { x: state.x, y: state.y, options: [] });
    const cell = cells.get(key);
    const same = cell.options.some(o =>
      o.heading === destination.heading &&
      o.remainingMovement === destination.remainingMovement &&
      o.distanceSinceTurn === destination.distanceSinceTurn &&
      o.diagonalParity === destination.diagonalParity &&
      o.turnSide === destination.turnSide);
    if (!same) cell.options.push(destination);
  }

  function explore(state) {
    const key = [
      state.x, state.y, state.heading, state.remaining,
      state.distanceSinceTurn, state.diagonalParity,
      state.turnSide, state.elevation
    ].join(',');
    if (visited.has(key)) return;
    visited.add(key);
    saveState(state);
    if (state.remaining < gridDistance / 2) return;

    const dz = Math.sign(targetElevation - state.elevation) * gridDistance;
    const speedMultiplier = dz > 0 ? 0.5 : dz < 0 ? 2 : 1;
    const instantaneousSpeed = currentSpeed * speedMultiplier;
    const stepTurnDistance = turnDistanceForSpeed(instantaneousSpeed);
    const stepTurnOptions = turnOptionsForSpeed(instantaneousSpeed);

    let allowedTurns = [0];
    if (stepTurnDistance <= gridDistance || state.distanceSinceTurn >= stepTurnDistance) {
      if (state.turnSide === -1) allowedTurns = stepTurnOptions.filter(t => t <= 0);
      else if (state.turnSide === 1) allowedTurns = stepTurnOptions.filter(t => t >= 0);
      else allowedTurns = stepTurnOptions;
    }

    for (const turn of allowedTurns) {
      const nextHeading = (state.heading + turn + 8) % 8;
      const direction = DIRECTIONS[nextHeading];
      const isDiagonal =
        Number(direction.x !== 0) + Number(direction.y !== 0) + Number(dz !== 0) >= 2;
      const baseCost = isDiagonal
        ? gridDistance * (state.diagonalParity ? 2 : 1)
        : gridDistance;
      const stepCost = baseCost / speedMultiplier;
      if (stepCost > state.remaining) continue;

      const nextX = state.x + direction.x;
      const nextY = state.y + direction.y;
      const nextElevation = state.elevation + dz;
      if (typeof validateStep === 'function') {
        const result = validateStep({
          from: { x: state.x, y: state.y, elevation: state.elevation },
          to: { x: nextX, y: nextY, elevation: nextElevation },
          heading: nextHeading,
          baseCost,
          cost: stepCost
        });
        if (result === false) continue;
      }

      const nextTurnSide = turn < 0 ? -1 : turn > 0 ? 1 : state.turnSide;
      const nextDistance = (turn === 0 ? state.distanceSinceTurn : 0) + baseCost;
      explore({
        x: nextX,
        y: nextY,
        elevation: nextElevation,
        instantaneousSpeed,
        heading: nextHeading,
        remaining: state.remaining - stepCost,
        distanceSinceTurn: Math.min(turnDistanceForSpeed(currentSpeed * 2), nextDistance),
        diagonalParity: isDiagonal ? 1 - state.diagonalParity : state.diagonalParity,
        turnSide: nextTurnSide,
        turns: state.turns + (turn !== 0 ? 1 : 0),
        path: [...state.path, {
          x: nextX, y: nextY, heading: nextHeading,
          elevation: nextElevation, instantaneousSpeed,
          turnDistance: stepTurnDistance,
          maxTurnAngle: instantaneousSpeed <= 20 ? 90 : 45,
          turn: turn * 45, baseCost, cost: stepCost,
          remaining: state.remaining - stepCost
        }]
      });
    }
  }

  explore({
    x, y, heading, elevation,
    instantaneousSpeed: currentSpeed,
    remaining: remainingMovement,
    distanceSinceTurn: Math.min(turnDistanceForSpeed(currentSpeed * 2), distanceSinceTurn),
    diagonalParity,
    turnSide: 0,
    turns: 0,
    path: []
  });

  return {
    currentSpeed,
    elevation,
    targetElevation,
    turnDistance,
    maxTurnAngle: currentSpeed <= 20 ? 90 : 45,
    cells: Array.from(cells.values()).map(cell => {
      cell.options.sort((a, b) =>
        a.cost - b.cost ||
        b.distanceSinceTurn - a.distanceSinceTurn ||
        a.turns - b.turns);
      return { ...cell.options[0], options: cell.options };
    })
  };
}

export {
  generateFlightFan,
  DIRECTIONS,
  turnDistanceForSpeed,
  turnOptionsForSpeed,
  arrowRotationForRelativeTurn
};
