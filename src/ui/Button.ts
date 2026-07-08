import Phaser from "phaser";
import { COLORS, FONT } from "./theme";

export interface ButtonOpts {
  width?: number;
  height?: number;
  color?: number; // accent / border color
  fill?: number; // panel fill
  fontSize?: number;
  onClick: () => void;
  disabled?: boolean;
}

// A custom-drawn, angular neon button (skewed panel, glow border, gloss).
export class Button extends Phaser.GameObjects.Container {
  private g: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private bw: number;
  private bh: number;
  private accent: number;
  private baseFill: number;
  private _disabled: boolean;

  constructor(scene: Phaser.Scene, x: number, y: number, text: string, opts: ButtonOpts) {
    super(scene, x, y);
    this.bw = opts.width ?? 240;
    this.bh = opts.height ?? 56;
    this.accent = opts.color ?? COLORS.cyan;
    this.baseFill = opts.fill ?? COLORS.panel;
    this._disabled = !!opts.disabled;

    this.g = scene.add.graphics();
    this.label = scene.add
      .text(0, 0, text, {
        fontFamily: FONT,
        fontSize: `${opts.fontSize ?? 22}px`,
        color: "#e8f0ff",
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    this.add([this.g, this.label]);
    this.draw(false);

    this.setSize(this.bw, this.bh);
    this.setInteractive(
      new Phaser.Geom.Rectangle(-this.bw / 2, -this.bh / 2, this.bw, this.bh),
      Phaser.Geom.Rectangle.Contains,
    );
    this.on("pointerover", () => !this._disabled && this.draw(true));
    this.on("pointerout", () => this.draw(false));
    this.on("pointerdown", () => {
      if (this._disabled) return;
      scene.tweens.add({ targets: this, scaleX: 0.96, scaleY: 0.96, duration: 60, yoyo: true });
      opts.onClick();
    });
    scene.add.existing(this);
  }

  setText(t: string) {
    this.label.setText(t);
  }

  setDisabled(d: boolean) {
    this._disabled = d;
    this.draw(false);
  }

  private draw(hover: boolean) {
    const g = this.g;
    const w = this.bw;
    const h = this.bh;
    const skew = 12;
    g.clear();
    const alpha = this._disabled ? 0.4 : 1;

    // skewed parallelogram points
    const pts = [
      { x: -w / 2 + skew, y: -h / 2 },
      { x: w / 2, y: -h / 2 },
      { x: w / 2 - skew, y: h / 2 },
      { x: -w / 2, y: h / 2 },
    ];

    // glow
    if (!this._disabled) {
      g.fillStyle(this.accent, hover ? 0.28 : 0.14);
      this.poly(g, pts, 6);
    }
    // fill gradient-ish (two stacked fills)
    g.fillStyle(this.baseFill, 0.96 * alpha);
    this.poly(g, pts, 0);
    g.fillStyle(this.accent, (hover ? 0.22 : 0.12) * alpha);
    this.poly(g, pts, 0);
    // gloss
    g.fillStyle(0xffffff, 0.06 * alpha);
    this.poly(
      g,
      pts.map((p, i) => ({ x: p.x, y: i < 2 ? p.y : -h / 2 + h * 0.42 })),
      0,
    );
    // border
    g.lineStyle(2, this.accent, alpha);
    this.polyStroke(g, pts);

    this.label.setAlpha(alpha);
  }

  private poly(g: Phaser.GameObjects.Graphics, pts: { x: number; y: number }[], grow: number) {
    g.beginPath();
    pts.forEach((p, i) => {
      const gx = p.x + (p.x > 0 ? grow : -grow);
      const gy = p.y + (p.y > 0 ? grow : -grow);
      if (i === 0) g.moveTo(gx, gy);
      else g.lineTo(gx, gy);
    });
    g.closePath();
    g.fillPath();
  }

  private polyStroke(g: Phaser.GameObjects.Graphics, pts: { x: number; y: number }[]) {
    g.beginPath();
    pts.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    g.closePath();
    g.strokePath();
  }
}
