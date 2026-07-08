import { CARS, RARITY, UPGRADE, REWARDS, BRAND, RACE, type StatKey } from "./config";
import { TRACKS } from "./game/Track";
import { State } from "./state/GameState";
import { fmtCurrency, fmtTime } from "./ui/theme";
import { World } from "./three/World";
import { CarPreview } from "./three/CarPreview";
import { Hud } from "./ui/hud";
import { RaceController, type RaceResultRow, type ScoreInfo } from "./race/RaceController";
import { Audio } from "./audio/Audio";
import { airdropEnabled, connectAndSignIn, signedIn, submitRace } from "./airdrop/client";
import { randomRacerName, randomWallet, makeRng } from "./web3/wallet";

const STAT_LABELS: { k: StatKey; label: string }[] = [
  { k: "speed", label: "TOP SPEED" },
  { k: "accel", label: "ACCELERATION" },
  { k: "handling", label: "HANDLING" },
  { k: "boost", label: "BOOST" },
];

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");

// BNB diamond emblem (procedural SVG, gold).
const BNB_DIAMOND = `<svg class="bnb-mark" viewBox="0 0 48 48" width="72" height="72" aria-hidden="true">
  <g fill="${BRAND.goldCss}">
    <rect x="19" y="3" width="10" height="10" transform="rotate(45 24 8)"/>
    <rect x="19" y="35" width="10" height="10" transform="rotate(45 24 40)"/>
    <rect x="3" y="19" width="10" height="10" transform="rotate(45 8 24)"/>
    <rect x="35" y="19" width="10" height="10" transform="rotate(45 40 24)"/>
    <rect x="16.5" y="16.5" width="15" height="15" transform="rotate(45 24 24)"/>
  </g>
</svg>`;

export class App {
  private ui: HTMLElement;
  private world: World;
  private hud: Hud;
  private preview: CarPreview;
  private audio = new Audio();
  private race: RaceController | null = null;
  private screenEl: HTMLElement | null = null;

  private trackIndex = 0;
  private viewCarId = State.selectedCarId;
  private sessionSeed = (Math.random() * 1e9) | 0;

  constructor() {
    this.ui = document.getElementById("ui")!;
    const canvas = document.getElementById("scene") as HTMLCanvasElement;
    this.world = new World(canvas);
    this.hud = new Hud(this.ui);
    this.preview = new CarPreview();

    this.audio.setEnabled(State.soundOn);
    this.audio.setVolume(State.volume);

    const resize = () => this.world.resize(window.innerWidth, window.innerHeight);
    window.addEventListener("resize", resize);
    resize();

    this.showMenu();
  }

  // ---- screen plumbing --------------------------------------------------

  private setScreen(el: HTMLElement) {
    if (this.screenEl) this.screenEl.remove();
    this.preview.stop();
    this.screenEl = el;
    this.ui.appendChild(el);
  }

  private el(tag: string, cls = "", html = ""): HTMLElement {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html) e.innerHTML = html;
    return e;
  }

  private button(label: string, cls: string, onClick: () => void): HTMLButtonElement {
    const b = document.createElement("button");
    b.className = `btn ${cls}`;
    b.textContent = label;
    b.onclick = () => {
      this.audio.uiClick();
      onClick();
    };
    return b;
  }

  private toast(msg: string) {
    const t = this.el("div", "toast");
    t.textContent = msg;
    (this.screenEl ?? this.ui).appendChild(t);
    setTimeout(() => t.remove(), 1800);
  }

  private statBars(carId: string, denom = 1.7): HTMLElement {
    const stats = State.effectiveStats(carId);
    const rar = RARITY[State.carDef(carId).rarity];
    const wrap = this.el("div");
    for (const s of STAT_LABELS) {
      const v = (stats as Record<StatKey, number>)[s.k] / denom;
      const bar = this.el("div", "statbar");
      bar.innerHTML = `<div class="lbl">${s.label}</div><div class="track"><div class="fill"></div></div>`;
      const fill = bar.querySelector(".fill") as HTMLElement;
      fill.style.width = `${Math.max(5, Math.min(100, v * 100))}%`;
      fill.style.background = hex(rar.color);
      wrap.appendChild(bar);
    }
    return wrap;
  }

  // ---- MENU -------------------------------------------------------------

  showMenu() {
    this.race = null;
    this.hud.hide();
    const s = this.el("div", "screen");

    s.appendChild(this.el("div", "brandrow", `${BNB_DIAMOND}<div class="title">${BRAND.title}</div>`));
    s.appendChild(this.el("div", "subtitle", `${BRAND.tagline} &nbsp;•&nbsp; SEASON 1`));
    if (State.bestScore > 0) {
      s.appendChild(this.el("div", "hiscore", `HIGH SCORE &nbsp; ${fmtCurrency(State.bestScore)}`));
    }

    // wallet hud
    const airdrop = airdropEnabled();
    const connected = airdrop ? signedIn() : State.walletConnected;
    const addr = airdrop
      ? signedIn()
        ? "Phantom (airdrop live)"
        : "Sign in to earn airdrop points"
      : State.walletConnected
        ? "Phantom  " + State.wallet
        : "Wallet not connected";
    const whud = this.el("div", "wallet-hud panel");
    whud.innerHTML = `<div><div class="bal">${fmtCurrency(State.currency)} $BNB</div>
      <div class="waddr">${addr}</div></div>`;
    if (!connected) {
      const c = this.button("CONNECT", "pink sm", () => {
        if (airdrop) {
          connectAndSignIn()
            .then(() => {
              this.toast("Wallet signed in");
              this.showMenu();
            })
            .catch((e) => this.toast(`connect failed: ${(e as Error).message}`));
        } else {
          State.connectWallet();
          this.toast("Phantom connected (simulated)");
          this.showMenu();
        }
      });
      whud.appendChild(c);
    }
    s.appendChild(whud);

    // car card
    const def = State.carDef(State.selectedCarId);
    const rar = RARITY[def.rarity];
    const card = this.el("div", "car-card panel");
    this.preview.setCar(def.bodyColor, def.accentColor, "cz");
    card.appendChild(this.preview.canvas);
    const info = this.el("div", "car-info");
    info.appendChild(this.el("div", "car-name", def.name));
    const rr = this.el("div", "car-rar", rar.label.toUpperCase() + " · YOUR RACER");
    rr.style.color = hex(rar.color);
    info.appendChild(rr);
    info.appendChild(this.statBars(def.id));
    card.appendChild(info);
    s.appendChild(card);

    // track selector
    const tsel = this.el("div", "track-sel");
    const tname = this.el("div", "tname", TRACKS[this.trackIndex].name);
    tsel.appendChild(this.button("‹", "dim sm", () => {
      this.trackIndex = (this.trackIndex - 1 + TRACKS.length) % TRACKS.length;
      tname.textContent = TRACKS[this.trackIndex].name;
    }));
    tsel.appendChild(tname);
    tsel.appendChild(this.button("›", "dim sm", () => {
      this.trackIndex = (this.trackIndex + 1) % TRACKS.length;
      tname.textContent = TRACKS[this.trackIndex].name;
    }));
    s.appendChild(tsel);

    // actions
    const actions = this.el("div", "menu-actions");
    actions.appendChild(this.button("PLAY", "green big", () => this.showLobby()));
    actions.appendChild(this.button("GARAGE", "", () => this.showGarage()));
    actions.appendChild(this.button("LEADERBOARD", "gold", () => this.showLeaderboard()));
    actions.appendChild(this.button("AIRDROP", "gold", () => { window.location.href = "./dashboard.html"; }));
    actions.appendChild(this.button("SETTINGS", "dim", () => this.showSettings()));
    s.appendChild(actions);

    s.appendChild(this.el("div", "footer-note",
      "Simulated economy — in-game $BNB only. No real crypto, no NFTs, no server. Runs 100% offline."));

    this.setScreen(s);
    this.preview.start();
  }

  // ---- GARAGE -----------------------------------------------------------

  showGarage() {
    this.hud.hide();
    if (!State.owns(this.viewCarId)) this.viewCarId = State.selectedCarId;
    const s = this.el("div", "screen");

    const head = this.el("div");
    head.style.cssText = "display:flex;align-items:center;justify-content:space-between;width:1120px;max-width:96vw;";
    head.innerHTML = `<div><div class="rtitle">GARAGE</div><div class="rsub">COLLECT · UPGRADE · DOMINATE</div></div>`;
    const bal = this.el("div");
    bal.style.cssText = "color:var(--gold);font-size:26px;font-weight:800;";
    bal.textContent = `${fmtCurrency(State.currency)} $BNB`;
    head.appendChild(bal);
    s.appendChild(head);

    const wrap = this.el("div", "garage-wrap");
    const list = this.el("div", "car-list");
    for (const c of CARS) {
      const owned = State.owns(c.id);
      const selected = State.selectedCarId === c.id;
      const rar = RARITY[c.rarity];
      const item = this.el("div", "car-item" + (this.viewCarId === c.id ? " viewing" : ""));
      if (this.viewCarId === c.id) item.style.borderColor = hex(rar.color);
      const chip = this.el("div", "chip2");
      chip.style.background = hex(c.bodyColor);
      item.appendChild(chip);
      const txt = this.el("div");
      txt.innerHTML = `<div class="nm" style="color:${owned ? "var(--text)" : "var(--dim)"}">${c.name}</div>
        <div class="st" style="color:${hex(rar.color)}">${rar.label.toUpperCase()}</div>`;
      item.appendChild(txt);
      const price = this.el("div", "price");
      price.textContent = selected ? "SELECTED" : owned ? "OWNED" : `${fmtCurrency(c.price)}`;
      price.style.color = selected ? "var(--green)" : owned ? "var(--cyan)" : "var(--gold)";
      item.appendChild(price);
      item.onclick = () => {
        this.viewCarId = c.id;
        this.showGarage();
      };
      list.appendChild(item);
    }
    wrap.appendChild(list);
    wrap.appendChild(this.garageDetail());
    s.appendChild(wrap);

    const back = this.el("div");
    back.style.cssText = "margin-top:18px;";
    back.appendChild(this.button("BACK TO MENU", "dim", () => this.showMenu()));
    s.appendChild(back);

    this.setScreen(s);
    this.preview.start();
  }

  private garageDetail(): HTMLElement {
    const def = State.carDef(this.viewCarId);
    const owned = State.owns(def.id);
    const selected = State.selectedCarId === def.id;
    const rar = RARITY[def.rarity];
    const d = this.el("div", "detail panel");
    d.style.borderColor = hex(rar.color);

    this.preview.setCar(def.bodyColor, def.accentColor, "cz");
    d.appendChild(this.preview.canvas);

    d.appendChild(this.el("div", "dname", def.name));
    const dr = this.el("div", "drar", rar.label.toUpperCase() + " CLASS");
    dr.style.color = hex(rar.color);
    d.appendChild(dr);
    d.appendChild(this.el("div", "dmeta", `NFT #${hashId(def.id)} · Season 1`));

    const ownedCar = State.ownedCar(def.id);
    const stats = State.effectiveStats(def.id);
    for (const s of STAT_LABELS) {
      const tier = ownedCar ? ownedCar.upgrades[s.k] : 0;
      const row = this.el("div", "upg-row");
      row.appendChild(this.el("div", "ulbl", s.label));
      const pips = this.el("div", "pips");
      for (let t = 0; t < UPGRADE.maxTier; t++) {
        const pip = this.el("div", "pip");
        if (t < tier) pip.style.background = hex(rar.color);
        pips.appendChild(pip);
      }
      row.appendChild(pips);
      const track = this.el("div", "upg-track");
      const fill = this.el("div", "upg-fill");
      fill.style.width = `${Math.min(100, ((stats as Record<StatKey, number>)[s.k] / 1.9) * 100)}%`;
      fill.style.background = hex(rar.color);
      track.appendChild(fill);
      row.appendChild(track);

      if (owned) {
        const maxed = tier >= UPGRADE.maxTier;
        const can = State.canUpgrade(def.id, s.k);
        const price = State.upgradePrice(def.id, s.k);
        const btn = this.button(maxed ? "MAX" : `+${fmtCurrency(price)}`, can && !maxed ? "green sm" : "dim sm", () => {
          if (State.buyUpgrade(def.id, s.k)) {
            this.toast(`${s.label} upgraded`);
            this.showGarage();
          }
        });
        btn.disabled = maxed || !can;
        row.appendChild(btn);
      }
      d.appendChild(row);
    }

    const action = this.el("div", "detail-action");
    if (!owned) {
      const can = State.currency >= def.price;
      const btn = this.button(`BUY — ${fmtCurrency(def.price)} $BNB`, can ? "gold big" : "dim big", () => {
        if (State.buyCar(def.id)) {
          this.toast(`${def.name} acquired`);
          this.showGarage();
        }
      });
      btn.disabled = !can;
      action.appendChild(btn);
    } else if (!selected) {
      action.appendChild(this.button("SELECT RACER", "big", () => {
        State.selectCar(def.id);
        this.showGarage();
      }));
    } else {
      const act = this.el("div", "", "✓ ACTIVE RACER");
      act.style.cssText = "color:var(--green);font-size:20px;font-weight:800;";
      action.appendChild(act);
    }
    d.appendChild(action);
    return d;
  }

  // ---- LEADERBOARD ------------------------------------------------------

  showLeaderboard() {
    this.hud.hide();
    const s = this.el("div", "screen");
    s.appendChild(this.el("div", "rtitle", "GLOBAL LEADERBOARD"));
    s.appendChild(this.el("div", "rsub", "SEASON 1 · TOP DEGENS BY BEST LAP"));

    const rng = makeRng(this.sessionSeed);
    interface LRow { name: string; wallet: string; bestMs: number; wins: number; isPlayer: boolean; }
    const rows: LRow[] = [];
    for (let i = 0; i < 11; i++) {
      rows.push({ name: randomRacerName(rng), wallet: randomWallet(rng), bestMs: 9000 + rng() * 9000, wins: Math.floor(rng() * 240), isPlayer: false });
    }
    rows.push({ name: "you", wallet: State.wallet, bestMs: State.bestLapMs ?? 0, wins: State.wins, isPlayer: true });
    rows.sort((a, b) => (a.bestMs > 0 ? a.bestMs : Infinity) - (b.bestMs > 0 ? b.bestMs : Infinity));

    const table = this.el("table", "grid") as HTMLTableElement;
    table.innerHTML = `<thead><tr><th>RANK</th><th>RACER</th><th>WALLET</th><th>WINS</th><th>BEST LAP</th></tr></thead>`;
    const tb = document.createElement("tbody");
    rows.forEach((r, i) => {
      const tr = document.createElement("tr");
      if (r.isPlayer) tr.className = "you";
      const rank = i + 1;
      tr.innerHTML = `<td>#${rank}</td><td>${r.isPlayer ? r.name + "  (YOU)" : r.name}</td>
        <td style="color:var(--dim)">${r.wallet}</td><td>${r.wins}</td>
        <td style="color:var(--cyan)">${r.bestMs > 0 ? fmtTime(r.bestMs) : "--"}</td>`;
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    s.appendChild(table);

    const acts = this.el("div", "row-actions");
    acts.appendChild(this.button("BACK", "dim", () => this.showMenu()));
    s.appendChild(acts);
    this.setScreen(s);
  }

  // ---- SETTINGS ---------------------------------------------------------

  showSettings() {
    const s = this.el("div", "screen");
    s.appendChild(this.el("div", "rtitle", "SETTINGS"));
    s.appendChild(this.el("div", "rsub", "SOUND · CONTROLS · SAVE"));

    const panel = this.el("div", "panel settings-panel");

    // sound toggle
    const soundRow = this.el("div", "set-row");
    soundRow.appendChild(this.el("div", "set-label", "SOUND"));
    const soundBtn = this.button(State.soundOn ? "ON" : "OFF", State.soundOn ? "green sm" : "dim sm", () => {
      const on = !State.soundOn;
      State.setSound(on);
      this.audio.setEnabled(on);
      soundBtn.textContent = on ? "ON" : "OFF";
      soundBtn.className = `btn sm ${on ? "green" : "dim"}`;
      if (on) this.audio.blip(660, 0.1);
    });
    soundRow.appendChild(soundBtn);
    panel.appendChild(soundRow);

    // volume slider
    const volRow = this.el("div", "set-row");
    volRow.appendChild(this.el("div", "set-label", "VOLUME"));
    const slider = document.createElement("input");
    slider.type = "range";
    slider.min = "0";
    slider.max = "100";
    slider.value = String(Math.round(State.volume * 100));
    slider.className = "slider";
    slider.oninput = () => {
      const v = Number(slider.value) / 100;
      State.setVolume(v);
      this.audio.setVolume(v);
    };
    slider.onchange = () => this.audio.blip(880, 0.08);
    volRow.appendChild(slider);
    panel.appendChild(volRow);

    // controls reference
    const ctrl = this.el("div", "set-controls");
    ctrl.innerHTML = `<div class="set-label">CONTROLS</div>
      <div class="ctrl-grid">
        <span>Drive</span><b>WASD / Arrows</b>
        <span>Boost</span><b>SPACE</b>
        <span>Use item</span><b>E</b>
        <span>Ultimate</span><b>Q</b>
        <span>Pause</span><b>ESC</b>
      </div>`;
    panel.appendChild(ctrl);

    // reset progress
    const resetRow = this.el("div", "set-row");
    resetRow.appendChild(this.el("div", "set-label", "PROGRESS"));
    resetRow.appendChild(this.button("RESET SAVE", "dim sm", () => {
      if (confirm("Reset all progress (cars, upgrades, $BNB, high score)?")) {
        State.reset();
        this.showMenu();
      }
    }));
    panel.appendChild(resetRow);

    s.appendChild(panel);

    const acts = this.el("div", "row-actions");
    acts.appendChild(this.button("BACK", "dim", () => this.showMenu()));
    s.appendChild(acts);
    this.setScreen(s);
  }

  // ---- RESULTS ----------------------------------------------------------

  showResults(rows: RaceResultRow[], coinBonus = 0, scoreInfo?: ScoreInfo) {
    this.hud.hide();
    const player = rows.find((r) => r.isPlayer);
    const placeIdx = player ? player.place - 1 : rows.length - 1;
    const beatRecord = player?.bestLapMs != null && (State.bestLapMs == null || player.bestLapMs < State.bestLapMs);
    const scoreBonus = scoreInfo ? Math.round(scoreInfo.score / 20) : 0;
    const placementReward = REWARDS.placement[placeIdx] ?? REWARDS.placement[REWARDS.placement.length - 1];
    const earned = placementReward + REWARDS.finishBonus + coinBonus + scoreBonus + (beatRecord ? REWARDS.lapRecordBonus : 0);
    State.addCurrency(earned);
    State.recordRace(placeIdx, player?.bestLapMs ?? null);

    // server-validated airdrop points (only the signed-in human player submits)
    if (airdropEnabled() && signedIn() && player && player.finished) {
      submitRace({
        placement: player.place,
        fieldSize: rows.length,
        laps: RACE.laps,
        bestLapMs: Math.round(player.bestLapMs ?? 0),
        totalMs: Math.round(player.timeMs ?? 0),
        clientScore: scoreInfo?.score ?? 0,
        carId: State.selectedCarId,
      }).then((r) => {
        if (r?.granted != null) this.toast(`+${r.granted} airdrop points (server-validated)`);
        else if (r?.error) this.toast(`airdrop: ${r.error}`);
      });
    }

    const win = placeIdx === 0;
    const s = this.el("div", "screen");
    const title = this.el("div", "rtitle", win ? "VICTORY" : `${ordinal(placeIdx + 1)} PLACE`);
    title.style.color = win ? "var(--gold)" : "var(--text)";
    s.appendChild(title);
    s.appendChild(this.el("div", "rsub", win ? "YOU TOPPED THE CHART · BAGS SECURED" : "GRIND BACK UP THE LEADERBOARD"));

    const table = this.el("table", "grid") as HTMLTableElement;
    table.innerHTML = `<thead><tr><th>POS</th><th>RACER</th><th>WALLET</th><th>BEST LAP</th><th>TIME</th></tr></thead>`;
    const tb = document.createElement("tbody");
    // with a big field, show the top 10 plus your row if you finished lower
    const TOP = 10;
    const shownRows = rows.filter((r, i) => i < TOP || r.isPlayer);
    let prevPlace = 0;
    for (const r of shownRows) {
      const tr = document.createElement("tr");
      if (r.isPlayer) tr.className = "you";
      if (r.place - prevPlace > 1) tr.classList.add("gaprow");
      prevPlace = r.place;
      tr.innerHTML = `<td>${ordinal(r.place)}</td>
        <td><span class="chip" style="background:${hex(r.bodyColor)}"></span> &nbsp;${r.isPlayer ? "YOU" : r.name}</td>
        <td style="color:var(--dim)">${r.wallet}</td>
        <td style="color:var(--cyan)">${r.bestLapMs ? fmtTime(r.bestLapMs) : "--"}</td>
        <td style="color:${r.finished ? "var(--text)" : "var(--red)"}">${r.finished ? fmtTime(r.timeMs ?? 0) : "DNF"}</td>`;
      tb.appendChild(tr);
    }
    table.appendChild(tb);
    s.appendChild(table);

    // score block
    if (scoreInfo) {
      const sc = this.el("div", "score-block");
      sc.innerHTML = `<div class="score-big">${fmtCurrency(scoreInfo.score)}<span> PTS</span></div>
        <div class="score-best">${scoreInfo.isRecord ? "★ NEW HIGH SCORE!" : "BEST " + fmtCurrency(scoreInfo.best)}</div>`;
      if (scoreInfo.isRecord) (sc.querySelector(".score-best") as HTMLElement).style.color = "var(--gold)";
      s.appendChild(sc);
    }

    s.appendChild(this.el("div", "earn", `+ ${fmtCurrency(earned)} $BNB`));
    let sub = `Placement ${fmtCurrency(placementReward)}  •  Finish ${REWARDS.finishBonus}`;
    if (coinBonus > 0) sub += `  •  Coins +${fmtCurrency(coinBonus)}`;
    if (scoreBonus > 0) sub += `  •  Score +${fmtCurrency(scoreBonus)}`;
    if (beatRecord) sub += `  •  New lap record +${REWARDS.lapRecordBonus}`;
    s.appendChild(this.el("div", "earn-sub", sub));
    s.appendChild(this.el("div", "balance-line", `Balance: ${fmtCurrency(State.currency)} $BNB`));

    const acts = this.el("div", "row-actions");
    acts.appendChild(this.button("RACE AGAIN", "green", () => this.startRace()));
    acts.appendChild(this.button("GARAGE", "", () => this.showGarage()));
    acts.appendChild(this.button("MAIN MENU", "dim", () => this.showMenu()));
    s.appendChild(acts);
    this.setScreen(s);
  }

  // ---- LOBBY (matchmaking flavour) --------------------------------------

  showLobby() {
    this.hud.hide();
    const total = RACE.bots + 1;
    const s = this.el("div", "screen");
    s.appendChild(this.el("div", "rtitle", "MATCHMAKING"));
    s.appendChild(this.el("div", "rsub", "FINDING RACERS ON BNB CHAIN"));
    const count = this.el("div", "lobby-count", `1 / ${total} RACERS`);
    s.appendChild(count);
    const list = this.el("div", "lobby-list");
    s.appendChild(list);
    const acts = this.el("div", "row-actions");
    s.appendChild(acts);

    // build the roster: YOU + simulated players
    const rng = makeRng((Math.random() * 1e9) | 0);
    const palette = [
      0x2a6df0, 0xd23b3b, 0x27c07a, 0x9b6bff, 0xf3ba2f, 0xff6bd0, 0x36c9ff, 0xe0552a,
      0x1f8f5f, 0xff9f1c, 0x8338ec, 0x06d6a0, 0xef476f, 0x118ab2, 0xffd166,
    ];
    const roster = [{ name: "YOU", wallet: State.wallet, you: true }];
    for (let i = 0; i < RACE.bots; i++) {
      roster.push({ name: randomRacerName(rng), wallet: randomWallet(rng), you: false });
    }

    let started = false;
    const begin = () => {
      if (started) return;
      started = true;
      clearInterval(timer);
      this.startRace();
    };
    acts.appendChild(this.button("START NOW", "green", begin));
    acts.appendChild(this.button("CANCEL", "dim", () => {
      started = true;
      clearInterval(timer);
      this.showMenu();
    }));

    let joined = 0;
    const addRow = () => {
      const p = roster[joined];
      const row = this.el("div", "lobby-row" + (p.you ? " you" : ""));
      const ping = 12 + Math.floor(Math.random() * 60);
      row.innerHTML = `<span class="lb-chip" style="background:${hex(palette[joined % palette.length])}"></span>
        <span class="lb-name">${p.you ? "YOU" : p.name}</span>
        <span class="lb-wallet">${p.wallet}</span>
        <span class="lb-ping">${ping}ms</span>`;
      list.appendChild(row);
      joined++;
      count.textContent = `${joined} / ${total} RACERS`;
      this.audio.blip(500 + joined * 12, 0.04, "sine", 0.12);
    };
    addRow(); // YOU first

    const timer = window.setInterval(() => {
      if (joined >= total) {
        clearInterval(timer);
        count.textContent = `GRID READY · ${total} RACERS`;
        count.classList.add("ready");
        this.audio.blip(880, 0.15);
        setTimeout(begin, 700);
        return;
      }
      addRow();
    }, 85);

    this.setScreen(s);
  }

  // ---- RACE -------------------------------------------------------------

  startRace() {
    if (this.screenEl) {
      this.screenEl.remove();
      this.screenEl = null;
    }
    this.preview.stop();
    this.race = new RaceController(
      this.world,
      this.hud,
      this.audio,
      (rows, coins, scoreInfo) => this.showResults(rows, coins, scoreInfo),
      () => this.showMenu(),
      () => this.startRace(),
    );
    this.race.start(this.trackIndex);
  }
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) & 0xffff;
  return h;
}
