import { generateFlightFan } from '../core/flight-fan.mjs';
import { getMaxFlySpeed } from '../core/flight-policy.mjs';

export function isPlayerOwnedToken(token) {
  if (!token?.actor) return false;
  return token.actor.testUserPermission?.(game.user, CONST.DOCUMENT_PERMISSION_LEVELS.OWNER) ??
    token.actor.isOwner ?? false;
}

export function getTokenElevation(token) {
  const elevation = token?.document?.elevation ?? token?.elevation;
  return Number.isFinite(elevation) ? elevation : 0;
}

export function getTokenGridPosition(token) {
  const center = token?.center;
  if (center && canvas?.grid) {
    const offset = canvas.grid.getOffset?.(center);
    if (offset) return { x: offset.i, y: offset.j };
  }
  const rect = token?.document?.x != null
    ? { x: token.document.x, y: token.document.y, width: token.document.width, height: token.document.height }
    : token;
  if (!rect || !canvas?.grid) return null;
  const centerPoint = {
    x: rect.x + (rect.width ?? 1) * canvas.grid.size / 2,
    y: rect.y + (rect.height ?? 1) * canvas.grid.size / 2
  };
  const offset = canvas.grid.getOffset?.(centerPoint);
  return offset ? { x: offset.i, y: offset.j } : null;
}

export function getGridDistanceFeet() {
  if (canvas?.grid?.type !== CONST.GRID_TYPES.SQUARE) return null;
  const units = canvas.scene?.grid?.units;
  if (units && units !== 'ft') return null;
  return canvas.scene?.grid?.distance ?? 5;
}

export function getTokenHeading(token, fallback = 2) {
  const heading = token?.document?.getFlag?.('pf2e-flight-control', 'flightHeading');
  return Number.isInteger(heading) ? heading : fallback;
}

export function canControlToken(token) {
  if (!token) return false;
  if (game.user.isGM) return true;
  return isPlayerOwnedToken(token);
}

export function getActorMaxFlySpeed(actor) {
  return getMaxFlySpeed(actor);
}

export function generateFoundryFan(token, state, validateStep) {
  const position = getTokenGridPosition(token);
  const gridDistance = getGridDistanceFeet();
  if (!position || !gridDistance) return null;
  try {
    return generateFlightFan({
      x: position.x,
      y: position.y,
      heading: state.heading,
      currentSpeed: state.selectedSpeed,
      remainingMovement: state.remainingMovement,
      distanceSinceTurn: state.distanceSinceTurn,
      diagonalParity: state.diagonalParity,
      gridDistance,
      elevation: getTokenElevation(token),
      targetElevation: state.targetElevation,
      validateStep
    });
  } catch (error) {
    console.warn('PF2e Flight Control: unable to generate fan', error);
    return null;
  }
}
