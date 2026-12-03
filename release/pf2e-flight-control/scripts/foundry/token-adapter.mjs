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

function getDocumentPixelCenter(token) {
  const document = token?.document;
  const source = document?._source ?? document;
  const grid = canvas?.grid;
  if (!source || !grid || !Number.isFinite(source.x) || !Number.isFinite(source.y)) return null;
  const sizeX = grid.sizeX ?? grid.size;
  const sizeY = grid.sizeY ?? grid.size;
  return {
    x: source.x + (source.width ?? document.width ?? 1) * sizeX / 2,
    y: source.y + (source.height ?? document.height ?? 1) * sizeY / 2
  };
}

export function getTokenPixelCenter(token) {
  const center = token?.center;
  if (center && Number.isFinite(center.x) && Number.isFinite(center.y)) return center;
  return getDocumentPixelCenter(token);
}

export function getTokenGridPosition(token) {
  const center = getDocumentPixelCenter(token) ?? getTokenPixelCenter(token);
  const offset = center && canvas?.grid?.getOffset?.(center);
  return offset ? { x: offset.j, y: offset.i } : null;
}

export function getCellCenterPoint(cell) {
  return canvas.grid.getCenterPoint({ i: cell.y, j: cell.x });
}

export function isTokenMovementBlocked(token, from, to) {
  const levelsApi = globalThis.CONFIG?.Levels?.API;
  const hasLevelsCollision = typeof levelsApi?.testCollision === 'function';
  if (!hasLevelsCollision && typeof token?.checkCollision !== 'function') return false;
  const origin = { ...getCellCenterPoint(from), z: from.elevation };
  const destination = { ...getCellCenterPoint(to), z: to.elevation };
  if (hasLevelsCollision) {
    return Boolean(levelsApi.testCollision(origin, destination, 'move', { source: token }));
  }
  if (typeof token?.checkCollision !== 'function') return false;
  return Boolean(token.checkCollision(
    { x: destination.x, y: destination.y, elevation: to.elevation },
    {
      origin: { x: origin.x, y: origin.y, elevation: from.elevation },
      type: 'move',
      mode: 'any'
    }
  ));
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

export function getTokenMovementAction(token) {
  const document = token?.document;
  return document?.movementAction ?? document?._inferMovementAction?.() ?? null;
}

export function isFlyMovementSelected(token) {
  return getTokenMovementAction(token) === 'fly';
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
