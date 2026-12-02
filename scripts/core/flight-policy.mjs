export const FLIGHT_POLICY = Object.freeze({
  speedIncrement: 5,
  altitudeIncrement: 5,
  reverseManeuverCost: 1,
  reverseDC: 30,
  manualHeadingChangeCost: 1,
  manualHeadingMaxAngle: 90,
  hoverConsumesAction: true,
  hoverConsumesManeuver: false,
  midFlySpeedChange: 'clamp',
  newFlyResetsParity: true,
  preserveDistanceAcrossElevationAndTurns: true
});

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function getManeuverAllowance(actor) {
  const legacy = Number(actor?.getFlag?.('pf2e-flight-control', 'maneuverAllowance'));
  if (Number.isFinite(legacy) && legacy > 0) return legacy;

  const items = actor?.items;
  if (!items) return 1;
  let aerobaticsMastery = false;
  let legendaryAcrobatics = false;

  for (const item of items) {
    const slug = item?.slug ?? item?.system?.slug;
    if (slug === 'aerobatics-mastery') aerobaticsMastery = true;
  }

  const prof = actor?.system?.skills?.acr?.rank ??
    actor?.system?.skills?.acrobatics?.rank;
  if (Number(prof) >= 4) legendaryAcrobatics = true;
  if (aerobaticsMastery && legendaryAcrobatics) return 3;
  if (aerobaticsMastery) return 2;
  return 1;
}

export function getMaxFlySpeed(actor) {
  const prepared = getSpeedValue(actor?.system?.movement?.speeds?.fly);
  if (prepared !== null) return prepared;

  const attributesSpeed = actor?.system?.attributes?.speed;
  const direct = getSpeedValue(attributesSpeed?.fly);
  if (direct !== null) return direct;

  const otherSpeeds = [
    ...(Array.isArray(attributesSpeed?.otherSpeeds) ? attributesSpeed.otherSpeeds : []),
    ...(Array.isArray(actor?._source?.system?.attributes?.speed?.otherSpeeds)
      ? actor._source.system.attributes.speed.otherSpeeds
      : [])
  ];

  const flySpeeds = otherSpeeds
    .filter(speed => speed?.type === 'fly')
    .map(getSpeedValue)
    .filter(speed => speed !== null);
  return flySpeeds.length ? Math.max(...flySpeeds) : 0;
}

function getSpeedValue(speed) {
  const value = typeof speed === 'number' ? speed : speed?.value;
  return Number.isFinite(value) ? Math.max(0, value) : null;
}
