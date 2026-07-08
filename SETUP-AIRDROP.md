# BNB Racer — Airdrop backend setup (DEVNET)

This branch (`airdrop-devnet`) adds a **server-validated** points + SOL airdrop system.
The live game on `main` is untouched. Nothing here pays real value until **you** provision a
DB + treasury and flip it on — and it should stay on **devnet** until legally reviewed.

> Read `## Guardrails` at the bottom before doing anything with real value.

## What's included
- `prisma/schema.prisma` — Wallet, Race, Cycle, CycleStanding, Payout.
- `api/` — Vercel Functions: `auth/nonce`, `auth/verify`, `race/submit`, `dashboard`, `me`,
  `airdrops`, `cron/rollup`, `admin/payouts`. Shared logic in `api/_lib/`.
- `dashboard.html` + `src/dashboard/` — public dashboard (pool, 30-min countdown, live leaderboard,
  past airdrops with tx links).
- `src/airdrop/client.ts` — Phantom sign-in + result submit, wired into the game (off by default).

## Core safety model
- The **client is not trusted.** `race/submit` validates lap times / placement and **computes the
  points itself** (`api/_lib/validate.ts`) — it ignores the client's claimed score except to log it.
- Bots never sign in and never submit, so they never earn or appear on the dashboard.
- Points are capped per race and per 30-min cycle; submissions are rate-limited; wallets prove ownership
  by signing a nonce. Flagged wallets are excluded from payout.

## 1. Database (Postgres)
1. Create a free Postgres (Neon / Supabase / Vercel Postgres) and copy its connection string.
2. `cp .env.example .env` and set `DATABASE_URL`.
3. Create the tables: `npm install` then `npx prisma db push` (or `npx prisma migrate dev` for migrations).

## 2. Solana wallets (devnet)
```bash
solana-keygen new -o treasury.json         # the pool wallet (only its PUBKEY is used server-side)
solana-keygen new -o signer.json           # a SEPARATE low-balance hot wallet for auto-payouts
solana config set --url devnet
solana airdrop 2 $(solana address -k treasury.json)   # fund the devnet treasury
```
Set in env:
- `TREASURY_PUBKEY` = `solana address -k treasury.json` (public, read-only).
- `SIGNER_SECRET` = base58 of `signer.json` (ONLY needed for automated payouts; leave blank for manual).
  Get base58: `cat signer.json` is a byte array — convert to base58 with any keypair tool, or keep manual mode.

Keep `SOLANA_NETWORK=devnet`.

## 3. Secrets
Generate three random strings and set `SESSION_SECRET`, `CRON_SECRET`, `ADMIN_SECRET`
(e.g. `openssl rand -hex 32`).

## 4. Vercel env vars
In Vercel → Project → Settings → Environment Variables, add everything from `.env.example`
**server-side** (Production + Preview). Then the two frontend flags:
- `VITE_ENABLE_AIRDROP = 1`  (turns on wallet sign-in + submit in the game)
- `VITE_API_BASE = ` (blank = same origin `/api`)

Never prefix a secret with `VITE_` — those ship to the browser.

## 5. The 30-minute job (choose one)
- **Vercel Cron (needs Pro):** add to `vercel.json`:
  ```json
  { "crons": [{ "path": "/api/cron/rollup", "schedule": "*/30 * * * *" }] }
  ```
  Vercel sends `Authorization: Bearer <CRON_SECRET>` automatically.
- **Free external pinger (Hobby plan):** at cron-job.org (or similar), every 30 min POST to
  `https://<your-app>/api/cron/rollup` with header `x-cron-secret: <CRON_SECRET>`.

## 6. Deploy
Deploy this branch (or merge to `main` once tested): `npx vercel --prod`.
`prisma generate` runs automatically in `postinstall` and the build.

## 7. Payouts (manual-assisted first — recommended)
Each rollup ranks validated points, snapshots `POOL_PERCENT_PER_CYCLE` of the treasury, and creates
**pending** payouts. It does NOT send SOL by itself.
- List pending: `GET /api/admin/payouts` with header `x-admin-secret: <ADMIN_SECRET>`.
- Send one via the signer: `POST /api/admin/payouts` `{ "payoutId": "...", "action": "send" }`.
- Or send manually from your wallet, then record it: `{ "payoutId": "...", "action": "mark", "txSignature": "..." }`.
- Flag a cheater: `{ "action": "flag", "wallet": "...", "reason": "..." }`.
Only after this feels safe, set `PAYOUT_MODE=auto` (and keep `PER_CYCLE_SPEND_CAP_LAMPORTS` low).
Kill switch: `PAYOUTS_DISABLED=1`.

## Knobs
See `.env.example` — cycle length, pool %, split, min races, point caps, min lap time, rate limits,
payout mode, per-cycle spend cap, network.

## Guardrails
- **Devnet until fully tested.** Real-value, gameplay-based airdrops may implicate gambling / prize /
  money-transmission law depending on jurisdiction. Get legal review before mainnet. This is not legal advice.
- A client-side game is inherently cheatable. These checks reduce abuse but do not eliminate it. Keep
  payout caps conservative and review flagged wallets, especially early.
- Treasury/signer keys are server-side only. The signer is a dedicated low-balance hot wallet, never your
  main treasury.
