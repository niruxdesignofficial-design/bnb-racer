// Arcade scoring with a combo multiplier. Actions (coins, pads, overtakes,
// drifts, ultis, laps) add points scaled by the current multiplier, which grows
// as you chain actions and decays if you stop. Hazards break the combo.

export const COMBO_MAX = 8;
const COMBO_WINDOW = 3.2; // seconds before the multiplier decays

export class Score {
  points = 0;
  multiplier = 1;
  driftBank = 0;
  private comboTimer = 0;
  private driftActive = false;

  reset() {
    this.points = 0;
    this.multiplier = 1;
    this.driftBank = 0;
    this.comboTimer = 0;
    this.driftActive = false;
  }

  get comboFrac(): number {
    return Math.max(0, this.comboTimer / COMBO_WINDOW);
  }

  private bump(step = 0.5) {
    this.multiplier = Math.min(COMBO_MAX, this.multiplier + step);
    this.comboTimer = COMBO_WINDOW;
  }

  // scored with the current multiplier; returns the delta added
  add(base: number, comboStep = 0.5): number {
    const delta = Math.round(base * this.multiplier);
    this.points += delta;
    this.bump(comboStep);
    return delta;
  }

  // flat points that neither use nor build the combo (e.g. finish bonus)
  addFlat(pts: number) {
    this.points += Math.round(pts);
  }

  breakCombo() {
    this.multiplier = 1;
    this.comboTimer = 0;
    this.driftBank = 0;
    this.driftActive = false;
  }

  // call every frame; returns banked drift points when a drift ends (else 0)
  updateDrift(dt: number, driftAmount: number, speed: number): number {
    if (driftAmount > 0.45 && speed > 90) {
      this.driftActive = true;
      this.driftBank += 55 * driftAmount * dt;
      this.comboTimer = Math.max(this.comboTimer, 0.6);
      return 0;
    }
    if (this.driftActive && this.driftBank > 0) {
      const delta = Math.round(this.driftBank * this.multiplier);
      this.points += delta;
      this.bump(1);
      this.driftBank = 0;
      this.driftActive = false;
      return delta;
    }
    this.driftActive = false;
    return 0;
  }

  tick(dt: number) {
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.multiplier = 1;
    }
  }
}
