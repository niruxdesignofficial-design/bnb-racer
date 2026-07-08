import Phaser from "phaser";
import { CARS, RARITY, UPGRADE, type StatKey } from "../config";
import { COLORS, CSS, FONT, fmtCurrency } from "../ui/theme";
import { Button } from "../ui/Button";
import { State } from "../state/GameState";
import { carTextureKey } from "../game/textures";

const STAT_LABELS: { k: StatKey; label: string }[] = [
  { k: "speed", label: "TOP SPEED" },
  { k: "accel", label: "ACCELERATION" },
  { k: "handling", label: "HANDLING" },
  { k: "boost", label: "BOOST" },
];

export class GarageScene extends Phaser.Scene {
  private viewCarId = State.selectedCarId;
  private dynamic: Phaser.GameObjects.GameObject[] = [];
  private balanceText!: Phaser.GameObjects.Text;

  constructor() {
    super("Garage");
  }

  create() {
    this.viewCarId = State.selectedCarId;
    const w = this.scale.width;
    const h = this.scale.height;
    this.add.rectangle(0, 0, w, h, COLORS.bg).setOrigin(0);
    this.backdrop();

    this.add.text(40, 30, "GARAGE", {
      fontFamily: FONT,
      fontSize: "44px",
      color: CSS.text,
      fontStyle: "bold",
    });
    this.add.text(42, 82, "COLLECT  •  UPGRADE  •  DOMINATE", {
      fontFamily: FONT,
      fontSize: "13px",
      color: CSS.cyan,
      fontStyle: "bold",
    });

    this.balanceText = this.add
      .text(w - 40, 44, "", {
        fontFamily: FONT,
        fontSize: "26px",
        color: CSS.gold,
        fontStyle: "bold",
      })
      .setOrigin(1, 0.5);

    new Button(this, w - 110, h - 44, "BACK", {
      color: COLORS.textDim,
      width: 160,
      height: 44,
      onClick: () => this.scene.start("Menu"),
    });

    this.render();
  }

  private render() {
    for (const o of this.dynamic) o.destroy();
    this.dynamic = [];
    this.balanceText.setText(`${fmtCurrency(State.currency)} $PUMP`);
    this.renderCarList();
    this.renderDetail();
  }

  private track(o: Phaser.GameObjects.GameObject) {
    this.dynamic.push(o);
    return o;
  }

  private renderCarList() {
    const startX = 40;
    const startY = 130;
    const cardW = 300;
    const cardH = 84;
    const gap = 12;

    CARS.forEach((def, i) => {
      const y = startY + i * (cardH + gap);
      const owned = State.owns(def.id);
      const selected = State.selectedCarId === def.id;
      const viewing = this.viewCarId === def.id;
      const rar = RARITY[def.rarity];

      const g = this.add.graphics();
      g.fillStyle(COLORS.panel, viewing ? 1 : 0.7);
      g.fillRoundedRect(startX, y, cardW, cardH, 10);
      g.lineStyle(viewing ? 2.5 : 1.5, viewing ? rar.color : COLORS.panelEdge, 1);
      g.strokeRoundedRect(startX, y, cardW, cardH, 10);
      this.track(g);

      this.track(this.add.image(startX + 46, y + cardH / 2, carTextureKey(def.id)).setScale(1.4));
      this.track(
        this.add.text(startX + 90, y + 14, def.name, {
          fontFamily: FONT,
          fontSize: "18px",
          color: owned ? CSS.text : CSS.textDim,
          fontStyle: "bold",
        }),
      );
      this.track(
        this.add.text(startX + 90, y + 40, rar.label.toUpperCase(), {
          fontFamily: FONT,
          fontSize: "11px",
          color: `#${rar.color.toString(16).padStart(6, "0")}`,
          fontStyle: "bold",
        }),
      );
      const status = selected
        ? "SELECTED"
        : owned
          ? "OWNED"
          : `${fmtCurrency(def.price)} $PUMP`;
      this.track(
        this.add
          .text(startX + cardW - 14, y + 40, status, {
            fontFamily: FONT,
            fontSize: "13px",
            color: selected ? CSS.green : owned ? CSS.cyan : CSS.gold,
            fontStyle: "bold",
          })
          .setOrigin(1, 0),
      );

      const zone = this.add
        .zone(startX, y, cardW, cardH)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => {
        this.viewCarId = def.id;
        this.render();
      });
      this.track(zone);
    });
  }

  private renderDetail() {
    const w = this.scale.width;
    const def = CARS.find((c) => c.id === this.viewCarId)!;
    const owned = State.owns(def.id);
    const selected = State.selectedCarId === def.id;
    const rar = RARITY[def.rarity];
    const px = 400;
    const py = 130;
    const pw = w - px - 40;

    const g = this.add.graphics();
    g.fillStyle(COLORS.panel, 0.9);
    g.fillRoundedRect(px, py, pw, 440, 14);
    g.lineStyle(2, rar.color, 0.9);
    g.strokeRoundedRect(px, py, pw, 440, 14);
    // glow
    g.fillStyle(rar.color, 0.06);
    g.fillRoundedRect(px, py, pw, 120, 14);
    this.track(g);

    this.track(this.add.image(px + 110, py + 70, carTextureKey(def.id)).setScale(3));
    this.track(
      this.add.text(px + 200, py + 26, def.name, {
        fontFamily: FONT,
        fontSize: "32px",
        color: CSS.text,
        fontStyle: "bold",
      }),
    );
    this.track(
      this.add.text(px + 200, py + 66, rar.label.toUpperCase() + " CLASS", {
        fontFamily: FONT,
        fontSize: "14px",
        color: `#${rar.color.toString(16).padStart(6, "0")}`,
        fontStyle: "bold",
      }),
    );
    this.track(
      this.add.text(px + 200, py + 90, `NFT #${hashId(def.id)} • Season 1`, {
        fontFamily: FONT,
        fontSize: "12px",
        color: CSS.textDim,
      }),
    );

    // stats + upgrade rows
    const stats = State.effectiveStats(def.id);
    const ownedCar = State.ownedCar(def.id);
    STAT_LABELS.forEach((s, i) => {
      const y = py + 150 + i * 62;
      const tier = ownedCar ? ownedCar.upgrades[s.k] : 0;
      const norm = (stats as Record<StatKey, number>)[s.k] / 1.7;

      this.track(
        this.add.text(px + 26, y, s.label, {
          fontFamily: FONT,
          fontSize: "14px",
          color: CSS.textDim,
          fontStyle: "bold",
        }),
      );
      // tier pips
      for (let t = 0; t < UPGRADE.maxTier; t++) {
        const dot = this.add.graphics();
        dot.fillStyle(t < tier ? rar.color : 0x24304a, 1);
        dot.fillRoundedRect(px + 180 + t * 16, y + 1, 11, 11, 2);
        this.track(dot);
      }
      // bar
      const bar = this.add.graphics();
      bar.fillStyle(0x1a2233, 1);
      bar.fillRoundedRect(px + 26, y + 24, pw - 220, 14, 3);
      bar.fillStyle(rar.color, 0.95);
      bar.fillRoundedRect(px + 26, y + 24, (pw - 220) * Phaser.Math.Clamp(norm, 0.05, 1), 14, 3);
      this.track(bar);

      // upgrade button
      if (owned) {
        const maxed = tier >= UPGRADE.maxTier;
        const price = State.upgradePrice(def.id, s.k);
        const can = State.canUpgrade(def.id, s.k);
        const btn = new Button(this, px + pw - 90, y + 18, maxed ? "MAX" : `+${fmtCurrency(price)}`, {
          color: maxed ? COLORS.textDim : can ? COLORS.green : COLORS.textDim,
          width: 150,
          height: 40,
          fontSize: 15,
          disabled: maxed || !can,
          onClick: () => {
            if (State.buyUpgrade(def.id, s.k)) {
              this.flashToast(`${s.label} upgraded`);
              this.render();
            }
          },
        });
        this.track(btn);
      }
    });

    // action button: buy / select
    if (!owned) {
      const can = State.currency >= def.price;
      const btn = new Button(this, px + pw / 2, py + 410, `BUY  —  ${fmtCurrency(def.price)} $PUMP`, {
        color: can ? COLORS.gold : COLORS.textDim,
        width: 320,
        height: 48,
        disabled: !can,
        onClick: () => {
          if (State.buyCar(def.id)) {
            this.flashToast(`${def.name} acquired`);
            this.render();
          }
        },
      });
      this.track(btn);
    } else if (!selected) {
      const btn = new Button(this, px + pw / 2, py + 410, "SELECT RACER", {
        color: COLORS.cyan,
        width: 260,
        height: 48,
        onClick: () => {
          State.selectCar(def.id);
          this.render();
        },
      });
      this.track(btn);
    } else {
      this.track(
        this.add
          .text(px + pw / 2, py + 410, "✓ ACTIVE RACER", {
            fontFamily: FONT,
            fontSize: "20px",
            color: CSS.green,
            fontStyle: "bold",
          })
          .setOrigin(0.5),
      );
    }
  }

  private flashToast(msg: string) {
    const w = this.scale.width;
    const t = this.add
      .text(w / 2, 90, msg, {
        fontFamily: FONT,
        fontSize: "18px",
        color: CSS.green,
        backgroundColor: "#0d1220",
        padding: { x: 14, y: 8 },
      })
      .setOrigin(0.5)
      .setDepth(300);
    this.tweens.add({ targets: t, alpha: 0, y: 66, duration: 1500, delay: 500, onComplete: () => t.destroy() });
  }

  private backdrop() {
    const w = this.scale.width;
    const h = this.scale.height;
    const g = this.add.graphics().setDepth(-1);
    g.fillStyle(COLORS.cyan, 0.05);
    g.fillCircle(w * 0.2, h * 0.3, 300);
    g.fillStyle(COLORS.gold, 0.04);
    g.fillCircle(w * 0.85, h * 0.7, 300);
  }
}

function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) & 0xffff;
  return h;
}
