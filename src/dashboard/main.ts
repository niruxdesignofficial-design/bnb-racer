import "../ui/styles.css";
import "./dashboard.css";

const API = (import.meta.env.VITE_API_BASE as string) || "";
const LAMPORTS = 1_000_000_000;

const app = document.getElementById("app")!;
app.innerHTML = `
  <div class="dash">
    <header class="dash-head">
      <div class="dash-title">BNB RACER — AIRDROP</div>
      <a class="btn sm" href="./index.html">← BACK TO GAME</a>
    </header>
    <div class="pool-card panel">
      <div class="pool-label">NEXT AIRDROP POOL</div>
      <div class="pool-amt" id="pool">— SOL</div>
      <div class="pool-sub" id="poolsub"></div>
      <div class="countdown" id="countdown">--:--</div>
      <div class="pool-net" id="net"></div>
    </div>
    <div class="dash-grid">
      <div class="panel col">
        <div class="col-title">LIVE LEADERBOARD · THIS CYCLE</div>
        <div id="board" class="board">Loading…</div>
      </div>
      <div class="panel col">
        <div class="col-title">RECENT AIRDROPS</div>
        <div id="airdrops" class="airdrops">Loading…</div>
      </div>
    </div>
    <div class="panel how">
      <div class="col-title">HOW POINTS WORK</div>
      <p>Race real matches to earn points. Points are <b>validated on the server</b> from your placement and
      lap times — the browser can't award itself points, and bots never earn. Every <b id="mins">30</b> minutes the
      cycle closes and a share of the prize pool is airdropped to the top wallets. You need a minimum number of
      races to qualify. Payout transactions are posted below so every airdrop is verifiable on-chain.</p>
      <p class="disclaimer">Devnet. Simulated/test value. Not financial advice; real-value rewards may be
      regulated in your jurisdiction.</p>
    </div>
  </div>
`;

let endsAt = 0;

function sol(lamportsStr: string | number): string {
  const n = typeof lamportsStr === "string" ? Number(lamportsStr) : lamportsStr;
  return (n / LAMPORTS).toLocaleString("en-US", { maximumFractionDigits: 4 });
}

function tickCountdown() {
  const el = document.getElementById("countdown")!;
  if (!endsAt) return;
  const ms = endsAt - Date.now();
  if (ms <= 0) {
    el.textContent = "AIRDROP…";
    return;
  }
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  el.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
setInterval(tickCountdown, 1000);

async function loadDashboard() {
  try {
    const d = await fetch(`${API}/api/dashboard`).then((r) => r.json());
    if (!d.ok) throw new Error(d.error || "error");
    document.getElementById("pool")!.textContent = `${sol(d.cyclePoolLamports)} SOL`;
    document.getElementById("poolsub")!.textContent =
      `${d.poolPercentPerCycle}% of ${sol(d.treasuryLamports)} SOL treasury`;
    document.getElementById("net")!.textContent = `network: ${d.network}`;
    document.getElementById("mins")!.textContent = String(d.cycle.minutes);
    endsAt = new Date(d.cycle.endsAt).getTime();
    tickCountdown();

    const board = d.leaderboard as Array<{ rank: number; wallet: string; points: number; races: number; projectedLamports: string; qualified: boolean }>;
    document.getElementById("board")!.innerHTML = board.length
      ? `<div class="brow bhead"><span>#</span><span>WALLET</span><span>PTS</span><span>REWARD</span></div>` +
        board
          .map(
            (r) =>
              `<div class="brow${r.qualified ? "" : " unq"}"><span>${r.rank}</span><span class="mono">${r.wallet}</span>` +
              `<span>${r.points.toLocaleString()}</span><span class="rew">${Number(r.projectedLamports) > 0 ? sol(r.projectedLamports) + " ◎" : "—"}</span></div>`,
          )
          .join("")
      : `<div class="empty">No qualifying racers yet this cycle. Be the first.</div>`;
  } catch (e) {
    document.getElementById("board")!.innerHTML = `<div class="empty">Dashboard offline (backend not configured yet).</div>`;
    document.getElementById("pool")!.textContent = "— SOL";
  }
}

async function loadAirdrops() {
  try {
    const d = await fetch(`${API}/api/airdrops`).then((r) => r.json());
    if (!d.ok) throw new Error();
    const rows = d.airdrops as Array<{ endedAt: string; poolLamports: string; winners: Array<{ wallet: string; lamports: string; status: string; txUrl: string | null }> }>;
    document.getElementById("airdrops")!.innerHTML = rows.length
      ? rows
          .map(
            (c) =>
              `<div class="drop"><div class="drop-head"><span>${new Date(c.endedAt).toLocaleString()}</span><span>${sol(c.poolLamports)} SOL</span></div>` +
              c.winners
                .map(
                  (w) =>
                    `<div class="wrow"><span class="mono">${w.wallet}</span><span>${sol(w.lamports)} ◎</span>` +
                    `<span>${w.txUrl ? `<a href="${w.txUrl}" target="_blank" rel="noreferrer">tx ↗</a>` : `<i>${w.status}</i>`}</span></div>`,
                )
                .join("") +
              `</div>`,
          )
          .join("")
      : `<div class="empty">No airdrops yet.</div>`;
  } catch {
    document.getElementById("airdrops")!.innerHTML = `<div class="empty">—</div>`;
  }
}

loadDashboard();
loadAirdrops();
setInterval(loadDashboard, 10000);
setInterval(loadAirdrops, 30000);
