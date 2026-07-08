import Phaser from "phaser";
import { COLORS, CSS, FONT, fmtTime } from "../ui/theme";
import { Button } from "../ui/Button";
import { State } from "../state/GameState";
import { randomRacerName, randomWallet, makeRng } from "../web3/wallet";

interface Row {
  name: string;
  wallet: string;
  bestMs: number;
  wins: number;
  isPlayer: boolean;
}

export class LeaderboardScene extends Phaser.Scene {
  constructor() {
    super("Leaderboard");
  }

  create() {
    const w = this.scale.width;
    const h = this.scale.height;
    this.add.rectangle(0, 0, w, h, COLORS.bg).setOrigin(0);
    this.backdrop();

    this.add
      .text(w / 2, 56, "GLOBAL LEADERBOARD", {
        fontFamily: FONT,
        fontSize: "44px",
        color: CSS.text,
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    this.add
      .text(w / 2, 98, "SEASON 1  •  TOP DEGENS BY BEST LAP", {
        fontFamily: FONT,
        fontSize: "14px",
        color: CSS.gold,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    const rows = this.buildRows();

    const panelX = w / 2 - 380;
    const panelY = 140;
    const panelW = 760;
    const rowH = 40;
    const g = this.add.graphics();
    g.fillStyle(COLORS.panel, 0.9);
    g.fillRoundedRect(panelX, panelY, panelW, rowH * (rows.length + 1) + 14, 12);
    g.lineStyle(1.5, COLORS.panelEdge, 1);
    g.strokeRoundedRect(panelX, panelY, panelW, rowH * (rows.length + 1) + 14, 12);

    const hy = panelY + 12;
    this.head(panelX + 24, hy, "RANK");
    this.head(panelX + 110, hy, "RACER");
    this.head(panelX + 380, hy, "WALLET");
    this.head(panelX + 560, hy, "WINS");
    this.head(panelX + 660, hy, "BEST LAP");

    rows.forEach((r, i) => {
      const y = panelY + 14 + (i + 1) * rowH;
      if (r.isPlayer) {
        const hl = this.add.graphics();
        hl.fillStyle(COLORS.gold, 0.12);
        hl.fillRect(panelX + 6, y - 4, panelW - 12, rowH - 4);
        hl.lineStyle(1.5, COLORS.gold, 0.6);
        hl.strokeRect(panelX + 6, y - 4, panelW - 12, rowH - 4);
      }
      const rank = i + 1;
      const rankColor = rank === 1 ? CSS.gold : rank <= 3 ? CSS.cyan : CSS.textDim;
      const c = r.isPlayer ? CSS.gold : CSS.text;
      this.cell(panelX + 24, y, `#${rank}`, rankColor, "bold");
      this.cell(panelX + 110, y, r.isPlayer ? `${r.name}  (YOU)` : r.name, c, r.isPlayer ? "bold" : "normal");
      this.cell(panelX + 380, y, r.wallet, CSS.textDim);
      this.cell(panelX + 566, y, String(r.wins), CSS.text);
      this.cell(panelX + 660, y, r.bestMs > 0 ? fmtTime(r.bestMs) : "--", CSS.cyan);
    });

    new Button(this, w / 2, h - 50, "BACK", {
      color: COLORS.textDim,
      width: 200,
      onClick: () => this.scene.start("Menu"),
    });
  }

  private buildRows(): Row[] {
    const seed = (this.registry.get("sessionSeed") as number) ?? 42;
    const rng = makeRng(seed);
    const bots: Row[] = [];
    for (let i = 0; i < 11; i++) {
      // best laps roughly 9s..18s
      const bestMs = 9000 + rng() * 9000;
      bots.push({
        name: randomRacerName(rng),
        wallet: randomWallet(rng),
        bestMs,
        wins: Math.floor(rng() * 240),
        isPlayer: false,
      });
    }
    const player: Row = {
      name: State.walletConnected ? shortName(State.wallet) : "you",
      wallet: State.wallet,
      bestMs: State.bestLapMs ?? 0,
      wins: State.wins,
      isPlayer: true,
    };
    const all = [...bots, player];
    // sort by best lap; racers with no time sink to the bottom
    all.sort((a, b) => {
      const av = a.bestMs > 0 ? a.bestMs : Infinity;
      const bv = b.bestMs > 0 ? b.bestMs : Infinity;
      return av - bv;
    });
    return all;
  }

  private head(x: number, y: number, t: string) {
    this.add.text(x, y, t, { fontFamily: FONT, fontSize: "12px", color: CSS.textDim, fontStyle: "bold" });
  }
  private cell(x: number, y: number, t: string, color: string, style = "normal") {
    this.add.text(x, y, t, { fontFamily: FONT, fontSize: "16px", color, fontStyle: style }).setOrigin(0, 0.5);
  }
  private backdrop() {
    const w = this.scale.width;
    const h = this.scale.height;
    const g = this.add.graphics().setDepth(-1);
    g.fillStyle(COLORS.gold, 0.05);
    g.fillCircle(w * 0.5, h * 0.2, 300);
  }
}

function shortName(wallet: string): string {
  return wallet.replace("...", "").slice(0, 4).toLowerCase();
}
