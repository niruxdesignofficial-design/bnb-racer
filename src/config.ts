// ---------------------------------------------------------------------------
// PumpRace tuning knobs. Everything designers touch lives here.
// ---------------------------------------------------------------------------

export const GAME = {
  width: 1280,
  height: 720,
  backgroundColor: "#05060d",
};

export const RACE = {
  laps: 3,
  bots: 19, // simulated players; total cars = bots + 1 (a full lobby)
  countdownSeconds: 3,
  standingsShown: 8, // rows in the live standings panel
};

// Currency earned by finishing position (index 0 = 1st place).
export const REWARDS = {
  placement: [500, 300, 175, 90],
  finishBonus: 50, // just for completing a race
  lapRecordBonus: 40,
};

// Physics baseline (per-second units, scaled by delta). Cars multiply these by
// their own stat factors, so a car's stats meaningfully change how it drives.
export const PHYSICS = {
  baseTopSpeed: 340, // px/s
  baseAccel: 260, // px/s^2 forward
  baseBrake: 520, // px/s^2 while braking / reversing
  baseTurnRate: 3.1, // rad/s at full steer, at reference speed
  reverseTopSpeed: 130,
  drag: 0.9, // fraction of speed retained per second when coasting
  lateralGrip: 0.86, // fraction of sideways velocity killed per second (drift feel)
  offRoadDrag: 0.55, // extra slowdown when off the road surface
  wallBounce: 0.35, // restitution when shoved back onto the road
  carRadius: 16,
  carBounce: 0.7, // car-vs-car knock strength
  boost: {
    force: 520, // extra accel while boosting
    maxTopSpeedMult: 1.55, // boost lets you exceed normal top speed by this factor
    capacity: 1.8, // seconds of boost at full tank
    rechargePerSec: 0.28, // tank refill rate
    drainPerSec: 1.0,
  },
};

export type RarityId = "common" | "rare" | "elite";

export const RARITY: Record<RarityId, { label: string; color: number; glow: number }> = {
  common: { label: "Common", color: 0x8aa0b8, glow: 0x3a4a5c },
  rare: { label: "Rare", color: 0x36c9ff, glow: 0x0a5a7a },
  elite: { label: "Elite", color: 0xffcf4d, glow: 0x7a5600 },
};

// Upgrade economy: each stat has tiers; price grows per tier.
export const UPGRADE = {
  maxTier: 5,
  // multiplier applied to a stat per tier owned (tier 0 = base).
  perTier: {
    speed: 0.05,
    accel: 0.06,
    handling: 0.05,
    boost: 0.07,
  } as Record<StatKey, number>,
  basePrice: 120,
  priceGrowth: 1.6, // price = basePrice * growth^tier
};

export type StatKey = "speed" | "accel" | "handling" | "boost";

export interface CarStats {
  speed: number; // scales top speed
  accel: number; // scales acceleration
  handling: number; // scales turn rate + grip
  boost: number; // scales boost force + capacity
}

export interface CarDef {
  id: string;
  name: string;
  rarity: RarityId;
  bodyColor: number;
  accentColor: number;
  price: number; // 0 = owned from the start
  base: CarStats;
}

// The dealership / collection. Stats are 0.7..1.3-ish multipliers on baseline.
export const CARS: CarDef[] = [
  {
    id: "sol-hatch",
    name: "BNB Hatch",
    rarity: "common",
    bodyColor: 0x27c07a,
    accentColor: 0x0c3a24,
    price: 0,
    base: { speed: 0.92, accel: 1.0, handling: 1.05, boost: 0.9 },
  },
  {
    id: "degen-drift",
    name: "Degen Drift",
    rarity: "common",
    bodyColor: 0xd94f7a,
    accentColor: 0x3a0c1e,
    price: 900,
    base: { speed: 0.98, accel: 0.95, handling: 1.15, boost: 0.95 },
  },
  {
    id: "gas-guzzler",
    name: "Gas Guzzler",
    rarity: "common",
    bodyColor: 0xe0952a,
    accentColor: 0x3a2708,
    price: 1100,
    base: { speed: 1.08, accel: 0.9, handling: 0.9, boost: 1.0 },
  },
  {
    id: "moon-runner",
    name: "Moon Runner",
    rarity: "rare",
    bodyColor: 0x36c9ff,
    accentColor: 0x0a3a4c,
    price: 2600,
    base: { speed: 1.12, accel: 1.08, handling: 1.05, boost: 1.1 },
  },
  {
    id: "liquidator",
    name: "Liquidator",
    rarity: "rare",
    bodyColor: 0x9b6bff,
    accentColor: 0x2a1a4c,
    price: 3200,
    base: { speed: 1.15, accel: 1.05, handling: 1.12, boost: 1.05 },
  },
  {
    id: "validator-x",
    name: "Validator X",
    rarity: "elite",
    bodyColor: 0xffcf4d,
    accentColor: 0x4a3400,
    price: 6800,
    base: { speed: 1.25, accel: 1.18, handling: 1.18, boost: 1.25 },
  },
];

export const START_CURRENCY = 300;
export const START_CAR = "sol-hatch";

// ---------------------------------------------------------------------------
// BNB branding
// ---------------------------------------------------------------------------
export const BRAND = {
  title: "BNB RACER",
  tagline: "BNB CHAIN ARCADE RACING",
  currency: "$BNB",
  gold: 0xf3ba2f,
  goldCss: "#f3ba2f",
  black: 0x0b0e11,
};

// Meme callouts (speech + toast). Kept short so speechSynthesis reads well.
export const MEMES = {
  overtake: ["WAGMI", "PUMP IT", "Few understand", "LFG", "Number go up"],
  win: ["Funds are SAFU", "WAGMI", "Built different", "GG BNB"],
  hazard: ["RUG", "FUD", "Ngmi", "Down bad"],
  boostPad: ["GREEN CANDLE", "PUMP", "Send it"],
  coin: ["+BNB"],
};

// ---------------------------------------------------------------------------
// On-track chaos knobs
// ---------------------------------------------------------------------------
export const CHAOS = {
  coinValue: 12, // $BNB per coin collected in a race
  coinCount: 54, // coins scattered around the (longer) loop
  coinRadius: 26, // pickup distance
  coinRespawnSec: 6, // a collected coin comes back after this many seconds
  boostPadCount: 9,
  boostPadForce: 900, // instantaneous forward speed added
  boostPadRadius: 40,
  hazardCount: 11,
  hazardRadius: 34,
  hazardSlow: 0.55, // velocity retained when you hit a hazard
  hazardSpin: 2.4, // angular kick (rad/s-ish) when you hit it
  itemBoxCount: 8,
  itemBoxRadius: 32,
  itemBoxRespawnSec: 5,
};

export type ItemId = "shield" | "rocket" | "missile" | "pump";
export const ITEMS: Record<ItemId, { label: string; color: number; duration: number }> = {
  shield: { label: "SAFU SHIELD", color: 0x36c9ff, duration: 4 },
  rocket: { label: "ROCKET", color: 0xf3ba2f, duration: 1.6 },
  missile: { label: "FUD MISSILE", color: 0xe0552a, duration: 0 },
  pump: { label: "MINI PUMP", color: 0x27c07a, duration: 0.7 },
};

// ---------------------------------------------------------------------------
// Driver ultimates (charge fills from drifting + collecting coins)
// ---------------------------------------------------------------------------
export const ULTI = {
  chargePerCoin: 0.14,
  chargePerDriftSec: 0.10,
  passivePerSec: 0.03,
  duration: {
    cz: 3.2, // SAFU shield: invincible + ram
    doge: 2.0, // Much Speed: unstoppable dash
    elon: 2.4, // Rocket: huge boost
    palu: 1.8, // Degen Gamble: random big/small
  } as Record<string, number>,
};
