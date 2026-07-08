import Phaser from "phaser";
import { CARS, RARITY, type StatKey } from "../config";
import { TRACKS } from "../game/Track";
import { COLORS, CSS, FONT, fmtCurrency } from "../ui/theme";
import { Button } from "../ui/Button";
import { State } from "../state/GameState";
import { carTextureKey } from "../game/textures";

export class MenuScene extends Phaser.Scene {
  private trackIndex = 0;

  constructor() {
    super("Menu");
  }

  create() {
    this.trackIndex = (this.registry.get("trackIndex") as number) ?? 0;
    const w = this.scale.width;
    const h = this.scale.height;

    this.add.rectangle(0, 0, w, h, COLORS.bg).setOrigin(0);
    this.backdrop();

    // --- title -------------------------------------------------------------
    this.add
      .text(w / 2, 92, "PUMPRACE", {
        fontFamily: FONT,
        fontSize: "84px",
        color: CSS.text,
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setShadow(0, 0, CSS.cyan, 24, false, true);
    this.add
      .text(w / 2, 150, "ON-CHAIN ARCADE RACING  •  SEASON 1", {
        fontFamily: FONT,
        fontSize: "18px",
        color: CSS.cyan,
        fontStyle: "bold",
      })
      .setOrigin(0.5)
      .setAlpha(0.8);

    // --- wallet / balance (top-right) -------------------------------------
    this.walletHud();

    // --- car preview card --------------------------------------------------
    this.carCard();

    // --- track selector ----------------------------------------------------
    this.trackSelector();

    // --- main buttons ------------------------------------------------------
    new Button(this, w / 2, h - 150, "PLAY", {
      color: COLORS.green,
      width: 320,
      height: 68,
      fontSize: 30,
      onClick: () => {
        this.registry.set("trackIndex", this.trackIndex);
        this.scene.start("Race");
      },
    });
    new Button(this, w / 2 - 180, h - 78, "GARAGE", {
      color: COLORS.cyan,
      width: 200,
      onClick: () => this.scene.start("Garage"),
    });
    new Button(this, w / 2 + 180, h - 78, "LEADERBOARD", {
      color: COLORS.gold,
      width: 200,
      onClick: () => this.scene.start("Leaderboard"),
    });

    // --- honest footer -----------------------------------------------------
    this.add
      .text(
        w / 2,
        h - 24,
        "Simulated economy — in-game $PUMP only. No real crypto, no NFTs, no server. Runs 100% offline.",
        { fontFamily: FONT, fontSize: "13px", color: CSS.textDim },
      )
      .setOrigin(0.5);
  }

  private walletHud() {
    const w = this.scale.width;
    const g = this.add.graphics();
    g.fillStyle(COLORS.panel, 0.9);
    g.fillRoundedRect(w - 300, 20, 280, 64, 10);
    g.lineStyle(1.5, COLORS.panelEdge, 1);
    g.strokeRoundedRect(w - 300, 20, 280, 64, 10);

    const balance = this.add
      .text(w - 284, 30, `${fmtCurrency(State.currency)} $PUMP`, {
        fontFamily: FONT,
        fontSize: "20px",
        color: CSS.gold,
        fontStyle: "bold",
      });

    const walletText = this.add.text(w - 284, 58, "", {
      fontFamily: FONT,
      fontSize: "13px",
      color: CSS.textDim,
    });

    const refresh = () => {
      balance.setText(`${fmtCurrency(State.currency)} $PUMP`);
      walletText.setText(
        State.walletConnected ? `Phantom  ${State.wallet}` : "Wallet not connected",
      );
    };
    refresh();

    if (!State.walletConnected) {
      new Button(this, w - 90, 52, "CONNECT", {
        color: COLORS.pink,
        width: 120,
        height: 36,
        fontSize: 15,
        onClick: () => {
          State.connectWallet();
          refresh();
          this.flashToast("Phantom connected (simulated)");
        },
      });
    }
  }

  private carCard() {
    const w = this.scale.width;
    const cx = w / 2;
    const cy = 320;
    const def = CARS.find((c) => c.id === State.selectedCarId)!;
    const rar = RARITY[def.rarity];

    const g = this.add.graphics();
    g.fillStyle(COLORS.panel, 0.85);
    g.fillRoundedRect(cx - 260, cy - 90, 520, 210, 14);
    g.lineStyle(2, rar.color, 0.9);
    g.strokeRoundedRect(cx - 260, cy - 90, 520, 210, 14);

    // car sprite big
    this.add.image(cx - 170, cy - 10, carTextureKey(def.id)).setScale(2.4);

    this.add.text(cx - 90, cy - 74, def.name, {
      fontFamily: FONT,
      fontSize: "28px",
      color: CSS.text,
      fontStyle: "bold",
    });
    this.add
      .text(cx - 90, cy - 40, rar.label.toUpperCase() + "  •  YOUR RACER", {
        fontFamily: FONT,
        fontSize: "13px",
        color: `#${rar.color.toString(16).padStart(6, "0")}`,
        fontStyle: "bold",
      });

    // stat bars
    const stats = State.effectiveStats(def.id);
    const keys: { k: StatKey; label: string; norm: number }[] = [
      { k: "speed", label: "SPEED", norm: stats.speed / 1.6 },
      { k: "accel", label: "ACCEL", norm: stats.accel / 1.6 },
      { k: "handling", label: "HANDLING", norm: stats.handling / 1.6 },
      { k: "boost", label: "BOOST", norm: stats.boost / 1.6 },
    ];
    keys.forEach((s, i) => {
      const by = cy - 8 + i * 26;
      this.add.text(cx - 90, by, s.label, { fontFamily: FONT, fontSize: "12px", color: CSS.textDim });
      const bg = this.add.graphics();
      bg.fillStyle(0x1a2233, 1);
      bg.fillRoundedRect(cx + 10, by + 1, 220, 12, 3);
      bg.fillStyle(rar.color, 0.95);
      bg.fillRoundedRect(cx + 10, by + 1, 220 * Phaser.Math.Clamp(s.norm, 0.05, 1), 12, 3);
    });
  }

  private trackSelector() {
    const w = this.scale.width;
    const cy = 470;
    const label = this.add
      .text(w / 2, cy, "", { fontFamily: FONT, fontSize: "20px", color: CSS.text, fontStyle: "bold" })
      .setOrigin(0.5);
    const sub = this.add
      .text(w / 2, cy + 26, "TRACK", { fontFamily: FONT, fontSize: "12px", color: CSS.textDim })
      .setOrigin(0.5);
    void sub;
    const refresh = () => label.setText(TRACKS[this.trackIndex].name);
    refresh();

    new Button(this, w / 2 - 160, cy, "<", {
      color: COLORS.cyan,
      width: 50,
      height: 44,
      onClick: () => {
        this.trackIndex = (this.trackIndex - 1 + TRACKS.length) % TRACKS.length;
        refresh();
      },
    });
    new Button(this, w / 2 + 160, cy, ">", {
      color: COLORS.cyan,
      width: 50,
      height: 44,
      onClick: () => {
        this.trackIndex = (this.trackIndex + 1) % TRACKS.length;
        refresh();
      },
    });
  }

  private flashToast(msg: string) {
    const w = this.scale.width;
    const t = this.add
      .text(w / 2, 200, msg, {
        fontFamily: FONT,
        fontSize: "18px",
        color: CSS.green,
        backgroundColor: "#0d1220",
        padding: { x: 14, y: 8 },
      })
      .setOrigin(0.5)
      .setDepth(200);
    this.tweens.add({ targets: t, alpha: 0, y: 170, duration: 1600, delay: 600, onComplete: () => t.destroy() });
  }

  private backdrop() {
    const w = this.scale.width;
    const h = this.scale.height;
    const g = this.add.graphics().setDepth(-1);
    g.fillStyle(COLORS.cyan, 0.06);
    g.fillCircle(w * 0.12, h * 0.2, 300);
    g.fillStyle(COLORS.pink, 0.05);
    g.fillCircle(w * 0.9, h * 0.75, 320);
    g.fillStyle(COLORS.gold, 0.04);
    g.fillCircle(w * 0.8, h * 0.15, 200);
    // subtle grid
    g.lineStyle(1, 0xffffff, 0.03);
    for (let x = 0; x < w; x += 60) g.lineBetween(x, 0, x, h);
    for (let y = 0; y < h; y += 60) g.lineBetween(0, y, w, y);
  }
}
