/** Constantes d'équilibrage centralisées (toutes les unités sont en px et secondes). */
export const CFG = {
  step: 1 / 60,
  tile: 64,
  raftMaxHalf: 4, // radeau limité à 9x9 cases
  tileHp: 100,

  player: {
    radius: 14,
    speed: 150,
    swimSpeed: 85,
    accel: 1400,
    reviveTime: 2.2,
    downedLimit: 45,
    maxStat: 100,
  },

  needs: {
    hungerPerSec: 100 / 330,
    thirstPerSec: 100 / 230,
    swimThirstMult: 1.6,
    starveDamage: 1.6,
    regen: 0.6,
    regenThreshold: 55,
  },

  hook: {
    minRange: 110,
    maxRange: 380,
    chargeTime: 0.9,
    speedOut: 760,
    speedBack: 340,
    heavyBackSolo: 70,
    heavyBackDuo: 250,
    catchRadius: 30,
    predatorDamage: 16,
    cooldown: 0.25,
  },

  debris: {
    max: 26,
    /** Débris déjà présents au lancement, pour que la première minute ait du rythme. */
    seed: 9,
    spawnEvery: 1.15,
    despawnDist: 980,
    spawnDist: 760,
    flow: 26,
  },

  fishing: { time: 5.5, successChance: 0.75 },
  attack: { range: 78, damage: 34, cooldown: 0.45 },

  predator: {
    hp: 100,
    firstDelay: 75,
    respawnMin: 45,
    respawnMax: 85,
    circleMin: 7,
    circleMax: 13,
    biteDps: 9,
    swimmerDps: 14,
    speed: 120,
    fleeTime: 6,
  },

  stations: {
    collectorEvery: 26,
    collectorRainMult: 4,
    collectorMax: 3,
    cookTime: 8,
    brazierMax: 3,
    netEvery: 18,
    netMax: 3,
  },

  sail: {
    baseSpeed: 30,
    windSpeed: 52,
    dockDistance: 150,
    driftSpeed: 6,
  },

  world: {
    sightRadius: 2600,
    fogSightRadius: 1100,
  },

  day: {
    length: 300, // secondes par journée complète
    startAt: 0.3,
  },

  weather: {
    minDuration: 40,
    maxDuration: 85,
    waveEveryMin: 5,
    waveEveryMax: 10,
    waveDamage: 22,
  },

  island: {
    width: 34,
    height: 24,
    plateHold: 1.4,
    plateRadius: 26,
  },
} as const;

export type Config = typeof CFG;
