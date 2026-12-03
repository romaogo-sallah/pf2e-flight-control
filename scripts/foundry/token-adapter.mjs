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

function getSceneWallDocuments(scene) {
  const walls = scene?.walls;
  if (Array.isArray(walls?.contents)) return walls.contents;
  if (typeof walls?.values === 'function') return Array.from(walls.values());
  return Array.isArray(walls) ? walls : [];
}

function getSceneLevelDocuments(scene) {
  const levels = scene?.levels;
  if (Array.isArray(levels?.contents)) return levels.contents;
  if (typeof levels?.values === 'function') return Array.from(levels.values());
  return Array.isArray(levels) ? levels : [];
}

function getElevationFlag(value) {
  if (value === null || value === undefined || value === '') return null;
  const elevation = Number(value);
  return Number.isNaN(elevation) ? null : elevation;
}

function getWallIntersectionElevation(wall, from, to) {
  const coordinates = wall?.c ?? wall?._source?.c;
  if (!Array.isArray(coordinates) || coordinates.length < 4 ||
      !coordinates.slice(0, 4).every(Number.isFinite)) return null;

  const [wallX1, wallY1, wallX2, wallY2] = coordinates;
  const pathX = to.x - from.x;
  const pathY = to.y - from.y;
  const wallX = wallX2 - wallX1;
  const wallY = wallY2 - wallY1;
  const denominator = pathX * wallY - pathY * wallX;
  if (Math.abs(denominator) < Number.EPSILON) return null;

  const offsetX = wallX1 - from.x;
  const offsetY = wallY1 - from.y;
  const pathRatio = (offsetX * wallY - offsetY * wallX) / denominator;
  const wallRatio = (offsetX * pathY - offsetY * pathX) / denominator;
  if (pathRatio < 0 || pathRatio > 1 || wallRatio < 0 || wallRatio > 1) return null;
  return from.elevation + (to.elevation - from.elevation) * pathRatio;
}

function getWallElevationRange(document, levels) {
  const wallHeight = document.flags?.['wall-height'];
  const bottom = getElevationFlag(wallHeight?.bottom) ??
    getElevationFlag(document.elevation) ??
    getElevationFlag(document.flags?.levels?.rangeBottom) ??
    -Infinity;
  let top = getElevationFlag(wallHeight?.top) ??
    getElevationFlag(document.flags?.levels?.rangeTop);
  if (top === null) {
    const levelTops = levels
      .filter(level => level.elevation?.bottom === bottom)
      .map(level => level.elevation?.top)
      .filter(Number.isFinite);
    top = levelTops.length > 0 ? Math.max(...levelTops) : Infinity;
  }
  return { bottom, top };
}

function isSceneWallBlockingMovement(walls, levels, from, to) {
  const noMovement = globalThis.CONST?.WALL_MOVEMENT_TYPES?.NONE;
  const openDoor = globalThis.CONST?.WALL_DOOR_STATES?.OPEN;
  for (const wall of walls) {
    const document = wall?.document ?? wall;
    if (noMovement !== undefined && document.move === noMovement) continue;
    if (openDoor !== undefined && document.door && document.ds === openDoor) continue;
    const { bottom, top } = getWallElevationRange(document, levels);
    if (Math.max(from.elevation, to.elevation) < bottom ||
        Math.min(from.elevation, to.elevation) > top) continue;
    const placeable = document.object ?? wall?.object;
    if (placeable?.direction &&
        typeof placeable.isDirectionBetweenAngles === 'function') {
      const direction = Math.atan2(to.y - from.y, to.x - from.x);
      if (!placeable.isDirectionBetweenAngles(
        direction - Math.PI / 2,
        direction + Math.PI / 2
      )) continue;
    }

    const elevation = getWallIntersectionElevation(document, from, to);
    if (elevation === null) continue;
    if (elevation >= bottom && elevation <= top) return true;
  }
  return false;
}

function isSurfaceTransitionBlocked(scene, from, to) {
  if (from.elevation === to.elevation ||
      typeof scene?.testSurfaceCollision !== 'function') return false;
  return Boolean(scene.testSurfaceCollision(
    { x: from.x, y: from.y, elevation: from.elevation },
    { x: to.x, y: to.y, elevation: to.elevation },
    { type: 'move', mode: 'any' }
  ));
}

function isCollisionSegmentBlocked(token, scene, walls, levels, from, to) {
  const levelsApi = globalThis.CONFIG?.Levels?.API;
  const hasLevelsCollision = typeof levelsApi?.testCollision === 'function';
  const origin = { x: from.x, y: from.y, z: from.elevation };
  const destination = { x: to.x, y: to.y, z: to.elevation };
  if (hasLevelsCollision &&
      levelsApi.testCollision(origin, destination, 'move', { source: token })) {
    return true;
  }
  if (walls.length > 0) {
    return isSceneWallBlockingMovement(
      walls,
      levels,
      { ...origin, elevation: from.elevation },
      { ...destination, elevation: to.elevation }
    );
  }
  if (typeof token?.checkCollision === 'function' && token.checkCollision(
      { x: destination.x, y: destination.y, elevation: to.elevation },
      {
        origin: { x: origin.x, y: origin.y, elevation: from.elevation },
        type: 'move',
        mode: 'any'
      }
    )) return true;
  return false;
}

export function isTokenMovementBlocked(token, from, to, targetElevation = to.elevation) {
  const scene = token?.document?.parent ?? canvas?.scene;
  const walls = getSceneWallDocuments(scene);
  const levels = getSceneLevelDocuments(scene);
  const hasLevelsCollision = typeof globalThis.CONFIG?.Levels?.API?.testCollision === 'function';
  const hasSurfaceCollision = typeof scene?.testSurfaceCollision === 'function';
  if (!hasLevelsCollision &&
      typeof token?.checkCollision !== 'function' &&
      walls.length === 0 &&
      !hasSurfaceCollision) return false;

  const fromCenter = getCellCenterPoint(from);
  const toCenter = getCellCenterPoint(to);
  const actualFrom = { ...fromCenter, elevation: from.elevation };
  const actualTo = { ...toCenter, elevation: to.elevation };
  if (isSurfaceTransitionBlocked(scene, actualFrom, actualTo) ||
      isCollisionSegmentBlocked(token, scene, walls, levels, actualFrom, actualTo)) {
    return true;
  }

  if (targetElevation === from.elevation && targetElevation === to.elevation) return false;
  return isCollisionSegmentBlocked(
    token,
    scene,
    walls,
    levels,
    { ...fromCenter, elevation: targetElevation },
    { ...toCenter, elevation: targetElevation }
  );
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
