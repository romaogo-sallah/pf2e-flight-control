function getItemSlug(item) {
  const value = item?.slug ?? item?.system?.slug ?? item?.name ?? '';
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function getFallSurfaceOptions(scene, currentElevation) {
  if (!Number.isFinite(currentElevation)) return [];
  const levels = Array.from(scene?.levels ?? []);
  if (levels.length === 0) {
    return currentElevation > 0 ? [{ elevation: 0, label: 'Ground (0 ft)' }] : [];
  }

  const surfaces = new Map();
  for (const level of levels) {
    const elevation = level.elevation?.bottom;
    if (!Number.isFinite(elevation) || elevation >= currentElevation || surfaces.has(elevation)) {
      continue;
    }
    const name = typeof level.name === 'string' && level.name.trim()
      ? level.name.trim()
      : `Level at ${elevation} ft`;
    surfaces.set(elevation, { elevation, label: `${name} (${elevation} ft)` });
  }
  return Array.from(surfaces.values()).sort((a, b) => b.elevation - a.elevation);
}

export function getFirstFallSurfaceElevation(scene, currentElevation) {
  return getFallSurfaceOptions(scene, currentElevation)[0]?.elevation ?? null;
}

export function calculateFallDamage(actor, fallDistance) {
  if (!Number.isFinite(fallDistance) || fallDistance < 0) {
    throw new RangeError('Fall distance must be a non-negative number');
  }

  const items = Array.from(actor?.items ?? []);
  const hasCatFall = items.some(item =>
    item.type === 'feat' && getItemSlug(item) === 'cat-fall');
  const hasDaredevilBoots = items.some(item =>
    item.isEquipped && getItemSlug(item).startsWith('daredevil-boots'));
  const glidingMembraneReduction = items.reduce((reduction, item) => {
    if (!item.isEquipped) return reduction;
    const slug = getItemSlug(item);
    if (!slug.startsWith('gliding-membranes')) return reduction;
    return Math.max(reduction, slug.includes('greater') ? 50 : 25);
  }, 0);

  const rank = Number(actor?.skills?.acrobatics?.rank ??
    actor?.system?.skills?.acr?.rank ?? 0);
  const effectiveRank = hasCatFall
    ? Math.min(4, Math.max(0, rank) + Number(hasDaredevilBoots))
    : 0;
  const catFallReduction = [0, 10, 25, 50, 50][effectiveRank];
  const distanceReduction = catFallReduction +
    (hasDaredevilBoots && !hasCatFall ? 10 : 0) +
    glidingMembraneReduction;
  const adjustedDistance = Math.max(0, fallDistance - distanceReduction);
  const preventsDamage = hasCatFall && effectiveRank >= 4;

  return {
    fallDistance,
    distanceReduction,
    adjustedDistance,
    damage: preventsDamage ? 0 : Math.floor(adjustedDistance / 2),
    preventsDamage
  };
}
