// All airdrop knobs. Read from env so nothing sensitive is hard-coded.
// Values here are the [EDIT] config from the spec.

const num = (v: string | undefined, d: number) => (v == null || v === "" ? d : Number(v));

export const CONFIG = {
  network: (process.env.SOLANA_NETWORK ?? "devnet") as "devnet" | "mainnet-beta",
  rpcUrl: process.env.SOLANA_RPC ?? "",
  treasuryPubkey: process.env.TREASURY_PUBKEY ?? "",

  cycleMinutes: num(process.env.CYCLE_MINUTES, 30),
  poolPercentPerCycle: num(process.env.POOL_PERCENT_PER_CYCLE, 5), // % of pool paid each cycle
  minRacesPerCycle: num(process.env.MIN_RACES_PER_CYCLE, 3),
  payoutTopN: num(process.env.PAYOUT_TOP_N, 10),
  // payout split for ranks 1..N (must sum to ~100). 1st,2nd,3rd then 4..10 share.
  payoutSplit: (process.env.PAYOUT_SPLIT ?? "40,25,15,4,4,3,3,2,2,2")
    .split(",")
    .map((s) => Number(s.trim())),
  minPayoutLamports: num(process.env.MIN_PAYOUT_LAMPORTS, 1_000_000), // 0.001 SOL floor

  // anti-abuse
  maxPointsPerRace: num(process.env.MAX_POINTS_PER_RACE, 1500),
  maxPointsPerCycle: num(process.env.MAX_POINTS_PER_CYCLE, 9000),
  minLapMs: num(process.env.MIN_LAP_MS, 9000), // fastest physically-plausible lap
  minSecondsBetweenRaces: num(process.env.MIN_SECONDS_BETWEEN_RACES, 45),

  // payout mode: "manual" (admin sends) or "auto" (signer sends on rollup)
  payoutMode: (process.env.PAYOUT_MODE ?? "manual") as "manual" | "auto",
  perCycleSpendCapLamports: num(process.env.PER_CYCLE_SPEND_CAP_LAMPORTS, 50_000_000), // 0.05 SOL
  killSwitch: process.env.PAYOUTS_DISABLED === "1",
};

export function rpcEndpoint(): string {
  if (CONFIG.rpcUrl) return CONFIG.rpcUrl;
  return CONFIG.network === "mainnet-beta"
    ? "https://api.mainnet-beta.solana.com"
    : "https://api.devnet.solana.com";
}
