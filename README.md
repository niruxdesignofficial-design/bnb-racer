# BNB Racer

A **3D** top-down arcade racer with a **BNB Chain** aesthetic — drive a low-poly
car (steer, drift, boost) on a 3D track viewed from an angled overhead camera,
race 3 believable bots each riding a crypto driver (CZ, Palu, Doge, Elon),
grab coins and items, unleash your driver's ultimate, and collect + upgrade
cars in a garage using in-game `$BNB` you earn.

> **Honest disclaimer:** the economy is 100% simulated. `$BNB` here is an
> in-game currency only. There are **no real transactions, no NFTs, no server,
> no real wallet integration** beyond a cosmetic "connect" button. It runs
> entirely in your browser, offline. The crypto styling is theme, not a live
> on-chain economy.

## Play

- **Steer:** Arrow keys or `A` / `D`
- **Accelerate / brake+reverse:** `Up`/`Down` or `W` / `S`
- **Boost (nitro):** `Space` (limited tank, recharges)
- **Use item:** `E` (SAFU shield / rocket / mini-pump / FUD missile)
- **Ultimate:** `Q` (charges from drifting + coins; each driver's ulti differs)
- **Back to menu:** `Esc`

On track: collect gold **$BNB coins**, hit **green-candle boost pads**, dodge
**red rug-pull hazards**, and grab **item boxes**. Chain actions to build a
**combo multiplier** (up to x8) and rack up **points** — drifting banks points,
overtakes and a perfect start pay bonuses, hazards break your combo. Your final
**score** sets a persistent **high score** and converts to bonus `$BNB`.

Finish order across 3 laps decides your placement; placement + coins + score pay
out `$BNB`. Spend it in the **Garage** to buy new cars and upgrade their stats
(top speed, acceleration, handling, boost) — upgrades change how the car drives.
**Pause** with `ESC`; tweak sound/volume in **Settings**.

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

- **Three.js + Vite + TypeScript**, no external art — every car, track, texture
  and particle is generated procedurally at runtime, so there are no asset
  licenses to worry about.
- **Rendering** (`src/three/`): a `World` with ACES tone mapping, soft shadows
  and fog; low-poly cars (`buildCarMesh`); a procedural road ribbon with glowing
  neon curbs, checkered start line and pylons (`buildTrackMesh`); an angled
  overhead follow camera; sprite particles for boost/drift; and a spinning
  `CarPreview` used in the menu and garage.
- **Driving** (`src/game/Car.ts`): velocity-vector arcade model with a separate
  facing angle for a light, controllable drift. Delta-time based, identical feel
  at any FPS. This simulation is renderer-agnostic (pure 2D on a plane, mapped to
  the 3D ground) — the same code powered the earlier 2D build.
- **Tracks** (`src/game/Track.ts`): smooth closed loops built from control points
  via Catmull-Rom. The centerline is the source of truth for on-road tests,
  checkpoints, laps, and the bot racing line.
- **Bots** (`src/game/BotDriver.ts`): follow the racing line with a speed-scaled
  lookahead, ease off for sharp corners, boost on straights, make small mistakes,
  and vary in skill so races feel human. Stuck cars respawn on the line.
- **Economy / garage** (`src/state/GameState.ts`): currency, owned cars, and
  upgrade tiers. Persisted to `localStorage` so the collection survives reloads.
- **UI** (`src/App.ts`, `src/ui/`): the menu, garage, leaderboard, results and
  in-race HUD are HTML/CSS overlays on top of the WebGL canvas.

### Tuning

All the knobs (laps, bot count, rewards, physics, car stats, upgrade prices,
rarities, boost) live in `src/config.ts`.
