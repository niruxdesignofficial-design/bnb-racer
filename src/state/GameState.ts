// Persistent-ish player state. Kept in memory for the session and mirrored to
// localStorage so the garage "come back" loop survives a reload on the deployed
// static site. Falls back to pure in-memory if storage is unavailable.

import {
  CARS,
  START_CAR,
  START_CURRENCY,
  UPGRADE,
  type CarDef,
  type CarStats,
  type StatKey,
} from "../config";
import { randomWallet } from "../web3/wallet";

const KEY = "pumprace.save.v1";

export interface OwnedCar {
  id: string;
  upgrades: Record<StatKey, number>; // tier per stat
}

interface SaveData {
  currency: number;
  wallet: string; // the player's fake wallet id
  walletConnected: boolean;
  selectedCar: string;
  owned: OwnedCar[];
  bestLapMs: number | null;
  bestScore: number;
  wins: number;
  races: number;
  soundOn: boolean;
  volume: number; // 0..1
}

function freshSave(): SaveData {
  return {
    currency: START_CURRENCY,
    wallet: randomWallet(),
    walletConnected: false,
    selectedCar: START_CAR,
    owned: [{ id: START_CAR, upgrades: zeroUpgrades() }],
    bestLapMs: null,
    bestScore: 0,
    wins: 0,
    races: 0,
    soundOn: true,
    volume: 0.6,
  };
}

function zeroUpgrades(): Record<StatKey, number> {
  return { speed: 0, accel: 0, handling: 0, boost: 0 };
}

class GameStateStore {
  private data: SaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): SaveData {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SaveData;
        // guard against schema drift
        if (parsed && typeof parsed.currency === "number" && Array.isArray(parsed.owned)) {
          for (const o of parsed.owned) {
            o.upgrades = { ...zeroUpgrades(), ...o.upgrades };
          }
          return { ...freshSave(), ...parsed };
        }
      }
    } catch {
      /* ignore, use fresh */
    }
    return freshSave();
  }

  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* in-memory only */
    }
  }

  get currency() {
    return this.data.currency;
  }
  get wallet() {
    return this.data.wallet;
  }
  get walletConnected() {
    return this.data.walletConnected;
  }
  get selectedCarId() {
    return this.data.selectedCar;
  }
  get owned() {
    return this.data.owned;
  }
  get bestLapMs() {
    return this.data.bestLapMs;
  }
  get wins() {
    return this.data.wins;
  }
  get races() {
    return this.data.races;
  }
  get bestScore() {
    return this.data.bestScore;
  }
  get soundOn() {
    return this.data.soundOn;
  }
  get volume() {
    return this.data.volume;
  }

  setSound(on: boolean) {
    this.data.soundOn = on;
    this.save();
  }
  setVolume(v: number) {
    this.data.volume = Math.max(0, Math.min(1, v));
    this.save();
  }
  // returns true if this is a new record
  recordScore(score: number): boolean {
    if (score > this.data.bestScore) {
      this.data.bestScore = score;
      this.save();
      return true;
    }
    return false;
  }

  connectWallet() {
    this.data.walletConnected = true;
    this.save();
  }

  owns(id: string): boolean {
    return this.data.owned.some((o) => o.id === id);
  }

  ownedCar(id: string): OwnedCar | undefined {
    return this.data.owned.find((o) => o.id === id);
  }

  carDef(id: string): CarDef {
    return CARS.find((c) => c.id === id) ?? CARS[0];
  }

  selectCar(id: string) {
    if (this.owns(id)) {
      this.data.selectedCar = id;
      this.save();
    }
  }

  addCurrency(amount: number) {
    this.data.currency = Math.max(0, Math.round(this.data.currency + amount));
    this.save();
  }

  buyCar(id: string): boolean {
    if (this.owns(id)) return false;
    const def = this.carDef(id);
    if (this.data.currency < def.price) return false;
    this.data.currency -= def.price;
    this.data.owned.push({ id, upgrades: zeroUpgrades() });
    this.data.selectedCar = id;
    this.save();
    return true;
  }

  upgradePrice(id: string, stat: StatKey): number {
    const owned = this.ownedCar(id);
    const tier = owned ? owned.upgrades[stat] : 0;
    return Math.round(UPGRADE.basePrice * Math.pow(UPGRADE.priceGrowth, tier));
  }

  canUpgrade(id: string, stat: StatKey): boolean {
    const owned = this.ownedCar(id);
    if (!owned) return false;
    if (owned.upgrades[stat] >= UPGRADE.maxTier) return false;
    return this.data.currency >= this.upgradePrice(id, stat);
  }

  buyUpgrade(id: string, stat: StatKey): boolean {
    const owned = this.ownedCar(id);
    if (!owned || !this.canUpgrade(id, stat)) return false;
    this.data.currency -= this.upgradePrice(id, stat);
    owned.upgrades[stat] += 1;
    this.save();
    return true;
  }

  // Effective stats = base * (1 + perTier * tier).
  effectiveStats(id: string): CarStats {
    const def = this.carDef(id);
    const owned = this.ownedCar(id);
    const up = owned ? owned.upgrades : zeroUpgrades();
    return {
      speed: def.base.speed * (1 + UPGRADE.perTier.speed * up.speed),
      accel: def.base.accel * (1 + UPGRADE.perTier.accel * up.accel),
      handling: def.base.handling * (1 + UPGRADE.perTier.handling * up.handling),
      boost: def.base.boost * (1 + UPGRADE.perTier.boost * up.boost),
    };
  }

  recordRace(placement: number, bestLapMs: number | null) {
    this.data.races += 1;
    if (placement === 0) this.data.wins += 1;
    if (bestLapMs != null && (this.data.bestLapMs == null || bestLapMs < this.data.bestLapMs)) {
      this.data.bestLapMs = bestLapMs;
    }
    this.save();
  }

  reset() {
    this.data = freshSave();
    this.save();
  }
}

export const State = new GameStateStore();
