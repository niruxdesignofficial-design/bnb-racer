# PumpRace

A top-down arcade racer with a Solana/web3 **aesthetic** — you actually drive a
car (steer, drift, boost) on a 2D track seen from above, race 3 believable bots,
and collect + upgrade cars in a garage using in-game currency you earn.

> **Honest disclaimer:** the economy is 100% simulated. `$PUMP` is an in-game
> currency only. There are **no real transactions, no NFTs, no server, no
> wallet integration** beyond a cosmetic "connect" button. It runs entirely in
> your browser, offline. The crypto styling is theme, not a live on-chain economy.

## Play

- **Steer:** Arrow keys or `A` / `D`
- **Accelerate / brake+reverse:** `Up`/`Down` or `W` / `S`
- **Boost (nitro):** `Space` (limited tank, recharges)
- **Back to menu:** `Esc`

Finish order across 3 laps decides your placement; higher placement pays more
`$PUMP`. Spend it in the **Garage** to buy new cars and upgrade their stats
(top speed, acceleration, handling, boost) — upgrades change how the car drives.

## Run locally

```bash
npm install
npm run dev      # http://localhost:5180
npm run build    # typecheck + production build into dist/
```

## Deploy (Vercel)

It's a static Vite site. Point Vercel at the repo (framework auto-detected as
Vite) or run:

```bash
npm run build
npx vercel deploy dist --prod   # or drag dist/ into the Vercel dashboard
```

## How it's built

- **Phaser 3 + Vite + TypeScript**, no external art — every car and track is
  drawn procedurally at runtime (`src/game/textures.ts`), so there are no asset
  licenses to worry about.
- **Driving** (`src/game/Car.ts`): velocity-vector arcade model with a separate
  facing angle for a light, controllable drift. Delta-time based, identical feel
  at any FPS.
- **Tracks** (`src/game/Track.ts`): smooth closed loops built from control points
  via Catmull-Rom. The centerline is the source of truth for on-road tests,
  checkpoints, laps, and the bot racing line.
- **Bots** (`src/game/BotDriver.ts`): follow the racing line with a speed-scaled
  lookahead, ease off for sharp corners, boost on straights, make small mistakes,
  and vary in skill so races feel human. Stuck cars respawn on the line.
- **Economy / garage** (`src/state/GameState.ts`): currency, owned cars, and
  upgrade tiers. Persisted to `localStorage` so the collection survives reloads.

### Tuning

All the knobs (laps, bot count, rewards, physics, car stats, upgrade prices,
rarities, boost) live in `src/config.ts`.
