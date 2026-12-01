const THREAT_INTERVAL = 90;

// The layer follows the route. Threat grows on the sector's saved combat clock.
export function difficultyAt(x = 0, z = 0, elapsed = 0) {
  const coordinate = value => Number.isFinite(Number(value)) ? Math.floor(Math.abs(Number(value))) : 0;
  const depth = coordinate(x) + coordinate(z);
  const age = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0;
  const tier = 1 + Math.floor(age / THREAT_INTERVAL);
  const sustained = Math.max(0, age - 60);
  const endurance = Math.min(age, 600) * .001
    + Math.max(0, Math.min(age, 600) - 180) * .0006
    + Math.log1p(Math.max(0, age - 600) / 360) * .72;
  return {
    layer: depth + 1,
    tier,
    enemyLevel: 1 + depth * 2 + Math.floor(age / 120),
    enemyHealth: 1 + depth * .25 + depth ** 2 * .0085 + endurance,
    guardianHealth: 1 + depth * .70 + depth ** 1.25 * .095,
    lairHealth: 1 + Math.min(depth, 9) * .32 + Math.max(0, depth - 9) * .24,
    eliteChance: Math.min(.25, .045 + depth * .013 + (tier - 1) * .006),
    enemyDamage: 1 + Math.min(.42, Math.max(0, depth - 1) * .024) + Math.min(.38, sustained * .00062),
    speed: 1 + Math.min(depth, 12) * .035 + Math.min(450, Math.max(0, age - 150)) * .0007,
    batch: 3 + Math.min(3, Math.floor(depth / 3)) + Math.min(2, Math.floor(age / 150)),
    interval: Math.max(.47, 1.05 - Math.min(age, 420) * .0013 - Math.min(depth, 10) * .035),
  };
}
