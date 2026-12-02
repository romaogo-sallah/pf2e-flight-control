export function getGalcLevelChangeTarget(tokenDocument, elevation) {
  const game = globalThis.game;
  const galc = game?.modules?.get?.('galc');
  const scene = tokenDocument?.parent ?? globalThis.canvas?.scene;
  if (!galc?.active || !scene?.levels || !Number.isFinite(elevation)) return null;

  const defaultBehavior = game.settings.get('galc', 'defaultSB') || 'on';
  const behavior = scene.flags?.galc?.behavior || defaultBehavior;
  if (behavior !== 'on' && !(behavior === 'default' && defaultBehavior === 'on')) return null;

  const currentLevel = scene.levels.find(level => level.id === tokenDocument.level);
  if (!currentLevel || elevation >= currentLevel.elevation.bottom &&
      elevation < currentLevel.elevation.top) return null;

  const defaultInclusion = game.settings.get('galc', 'defaultLI') || 'included';
  const group = currentLevel.flags?.galc?.group;
  const levels = scene.levels.filter(level => {
    const levelGroup = level.flags?.galc?.group;
    const sameGroup = ((!group || group === '') && (!levelGroup || levelGroup === '')) ||
      levelGroup === group;
    const inclusion = level.flags?.galc?.inclusion || defaultInclusion;
    const included = inclusion === 'included' ||
      inclusion === 'default' && defaultInclusion === 'included';
    return sameGroup && included;
  });
  if (levels.length <= 1) return null;

  let target = levels.find(level =>
    elevation >= level.elevation.bottom && elevation < level.elevation.top);
  if (!target && elevation < currentLevel.elevation.bottom) {
    target = [...levels].sort((a, b) => a.elevation.bottom - b.elevation.bottom)[0];
  } else if (!target && elevation > currentLevel.elevation.top) {
    target = [...levels].sort((a, b) => b.elevation.top - a.elevation.top)[0];
  }
  return target?.id !== currentLevel.id ? target?.id ?? null : null;
}

export async function waitForGalcLevelChange(tokenDocument, targetLevelId) {
  const deadline = Date.now() + 3000;
  while (tokenDocument?.level !== targetLevelId && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  return tokenDocument?.level === targetLevelId;
}
