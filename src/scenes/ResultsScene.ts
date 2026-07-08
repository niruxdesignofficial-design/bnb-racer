import Phaser from "phaser";
import { REWARDS } from "../config";
import { COLORS, CSS, FONT, fmtTime, fmtCurrency } from "../ui/theme";
import { Button } from "../ui/Button";
import { State } from "../state/GameState";
import type { RaceResultRow } from "./RaceScene";

export class ResultsScene extends Phaser.Scene {
  constructor() {
    super("Results");
  }

  create() {
    const rows = (this.registry.get("raceResults") as RaceResultRow[]) ?? [];
    const player = rows.find((r) => r.isPlayer);
    const placeIdx = player ? player.place - 1 : rows.length - 1;

    // rewards + persistence (do this once, here)
    const beatRecord =
      player?.bestLapMs != null &&
      (State.bestLapMs == null || player.bestLapMs < State.bestLapMs);
    const placementReward = REWARDS.placement[placeIdx] ?? REWARDS.placement[REWARDS.placement.length - 1];
    const earned = placementReward + REWARDS.finishBonus + (beatRecord ? REWARDS.lapRecordBonus : 0);
    State.addCurrency(earned);
    State.recordRace(placeIdx, player?.bestLapMs ?? null);

    const w = this.scale.width;
    const h = this.scale.height;
    this.add.rectangle(0, 0, w, h, COLORS.bg).setOrigin(0);
    this.decorGlow();

    const win = placeIdx === 0;
    this.add
      .text(w / 2, 64, win ? "VICTORY" : `${ordinal(placeIdx + 1)} PLACE`, {
        fontFamily: FONT,
        fontSize: "56px",
        color: win ? CSS.gold : CSS.text,
        fontStyle: "bold",
      })
      .setOrigin(0.5);

    this.add
      .text(w / 2, 110, win ? "You topped the chart. Bags secured." : "Grind back up the leaderboard.", {
        fontFamily: FONT,
        fontSize: "18px",
        color: CSS.textDim,
      })
      .setOrigin(0.5);

    // results table
    const panelX = w / 2 - 340;
    const panelY = 150;
    const panelW = 680;
    const rowH = 46;
    const g = this.add.graphics();
    g.fillStyle(COLORS.panel, 0.9);
    g.fillRoundedRect(panelX, panelY, panelW, rowH * (rows.length + 1) + 16, 10);
    g.lineStyle(1.5, COLORS.panelEdge, 1);
    g.strokeRoundedRect(panelX, panelY, panelW, rowH * (rows.length + 1) + 16, 10);

    const headY = panelY + 14;
    this.header(panelX + 24, headY, "POS", 60);
    this.header(panelX + 96, headY, "RACER", 240);
    this.header(panelX + 360, headY, "WALLET", 150);
    this.header(panelX + 520, headY, "BEST LAP", 120);
    this.header(panelX + 620, headY, "TIME", 60);

    rows.forEach((r, i) => {
      const y = panelY + 16 + (i + 1) * rowH;
      if (r.isPlayer) {
        const hl = this.add.graphics();
        hl.fillStyle(COLORS.gold, 0.1);
        hl.fillRect(panelX + 6, y - 6, panelW - 12, rowH - 6);
      }
      const c = r.isPlayer ? CSS.gold : CSS.text;
      this.cell(panelX + 24, y, ordinal(r.place), c, "bold");
      this.add.image(panelX + 84, y + 8, r.carTextureKey).setScale(0.7);
      this.cell(panelX + 108, y, r.isPlayer ? "YOU" : r.name, c, r.isPlayer ? "bold" : "normal");
      this.cell(panelX + 360, y, r.wallet, CSS.textDim);
      this.cell(panelX + 520, y, r.bestLapMs ? fmtTime(r.bestLapMs) : "--", CSS.cyan);
      this.cell(panelX + 610, y, r.finished ? fmtTime(r.timeMs ?? 0) : "DNF", r.finished ? CSS.text : CSS.red);
    });

    // earnings
    const eY = panelY + rowH * (rows.length + 1) + 60;
    this.add
      .text(w / 2, eY, `+ ${fmtCurrency(earned)} $PUMP`, {
        fontFamily: FONT,
        fontSize: "34px",
        color: CSS.green,
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    let sub = `Placement ${fmtCurrency(placementReward)}  •  Finish ${REWARDS.finishBonus}`;
    if (beatRecord) sub += `  •  New lap record +${REWARDS.lapRecordBonus}`;
    this.add
      .text(w / 2, eY + 30, sub, { fontFamily: FONT, fontSize: "15px", color: CSS.textDim })
      .setOrigin(0.5);
    this.add
      .text(w / 2, eY + 52, `Balance: ${fmtCurrency(State.currency)} $PUMP`, {
        fontFamily: FONT,
        fontSize: "16px",
        color: CSS.gold,
      })
      .setOrigin(0.5);

    // buttons
    const by = h - 60;
    new Button(this, w / 2 - 280, by, "RACE AGAIN", {
      color: COLORS.green,
      width: 220,
      onClick: () => this.scene.start("Race"),
    });
    new Button(this, w / 2, by, "GARAGE", {
      color: COLORS.cyan,
      width: 220,
      onClick: () => this.scene.start("Garage"),
    });
    new Button(this, w / 2 + 280, by, "MAIN MENU", {
      color: COLORS.textDim,
      width: 220,
      onClick: () => this.scene.start("Menu"),
    });
  }

  private header(x: number, y: number, t: string, _w: number) {
    this.add.text(x, y, t, { fontFamily: FONT, fontSize: "13px", color: CSS.textDim, fontStyle: "bold" });
  }
  private cell(x: number, y: number, t: string, color: string, style = "normal") {
    this.add.text(x, y, t, { fontFamily: FONT, fontSize: "17px", color, fontStyle: style }).setOrigin(0, 0.5);
  }
  private decorGlow() {
    const w = this.scale.width;
    const g = this.add.graphics().setDepth(-1);
    g.fillStyle(COLORS.cyan, 0.05);
    g.fillCircle(w * 0.15, 120, 260);
    g.fillStyle(COLORS.gold, 0.05);
    g.fillCircle(w * 0.85, 200, 260);
  }
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
