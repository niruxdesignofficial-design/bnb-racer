// Web3 flavor: fake wallets + human-ish racer names. Pure aesthetic, no chain.

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function randomWallet(rng: () => number = Math.random): string {
  const pick = (n: number) =>
    Array.from({ length: n }, () => B58[Math.floor(rng() * B58.length)]).join("");
  return `${pick(4)}...${pick(4)}`;
}

const FIRST = [
  "Vitalik", "Satoshi", "Ansem", "Cobie", "Tetranode", "Gwart", "Loomdart",
  "DegenSpartan", "Hsaka", "Pentoshi", "GCR", "Zhu", "Su", "Frank", "Mando",
  "Ryoshi", "Anatoly", "Raj", "Toly", "Mert", "Kabir", "Nima", "Kaledora",
];
const HANDLE = [
  "eth", "sol", "sui", "degen", "based", "gm", "wagmi", "ngmi", "ape", "chad",
  "fren", "moon", "rekt", "pump", "hodl", "vibes", "alpha", "ser", "onchain",
];

export function randomRacerName(rng: () => number = Math.random): string {
  const a = FIRST[Math.floor(rng() * FIRST.length)];
  const b = HANDLE[Math.floor(rng() * HANDLE.length)];
  const style = Math.floor(rng() * 3);
  if (style === 0) return `${a}.${b}`;
  if (style === 1) return `${a}_${b}`;
  return `${a}${Math.floor(rng() * 900 + 100)}`;
}

// A tiny seedable RNG so a "session" leaderboard is stable within a run but
// shuffles between sessions.
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}
