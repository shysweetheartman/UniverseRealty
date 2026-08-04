# Universe Realty

An Atlas Earth-style idle real-estate game set in outer space. Every celestial
body is a grid of parcels: claim them, upgrade them, and collect rent that
accrues every second whether you are online or not.

## Gameplay

- **Universe Bucks (UB)** — the only currency in the system. Rent, parcel
  prices and upgrade costs are all denominated in it.
- **System map** — nine celestial bodies (Luna through Pluto). The further out,
  the pricier the land and the fatter the yield multiplier.
- **Parcels** — each planet is a `gridSize x gridSize` grid. Rarity is derived
  deterministically from the coordinates (`hashCoordinates` in `src/lib/game.ts`),
  so unclaimed land needs no database rows; only claimed parcels are persisted.
- **Rent** — a parcel earns `BASE_RENT_PER_SECOND * planet.rentMultiplier *
  rarityMultiplier * (1 + 0.4 * upgradeLevel)` per second, banked up to a
  24-hour cap until you collect.
- **Upgrades** — five levels per parcel, each costing twice the previous one.
- **Sponsored breaks** — watch a 15-second ad for 1 UB, once every ten minutes.
  The cooldown lives on `User.adRewardAt` and is enforced by the update's own
  `where` clause, so replaying `POST /api/ads/reward` cannot mint bucks.

  The spot is a real AdSense display unit when `NEXT_PUBLIC_ADSENSE_CLIENT` and
  `NEXT_PUBLIC_ADSENSE_SLOT` are set (both are public page values), otherwise an
  in-house placeholder renders. AdSense has no rewarded format or completion
  callback for the web, so watch time is unverifiable and the cooldown — not the
  timer — is what bounds the payout rate. `public/ads.txt` declares the
  publisher, which AdSense requires before it will serve.
- **Leaderboard** — ranks landlords by Universe Bucks plus portfolio value.

## Views

Both game views are 3D (react-three-fiber), client-only via `next/dynamic`:

- `SystemScene` — overhead solar system; bodies sit on log-spaced orbits and
  clicking one opens its parcel grid.
- `PlanetScene` — overhead parcel grid rendered as one `instancedMesh`; claimed
  plots rise a storey per upgrade level. The flat CSS grid (`ParcelGrid`) stays
  available behind a toggle as the keyboard-navigable fallback.

## Stack

Next.js 15 (App Router) · TypeScript · Tailwind · Prisma + SQLite · Vitest.

## Getting started

```bash
cp .env.example .env
npm install
npm run setup   # prisma generate + db push + seed the solar system
npm run dev
```

Open http://localhost:3000, create an account (new landlords start with
2,500 UB) and claim your first plot.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build and serve |
| `npm test` | Vitest unit tests plus economy integration tests (each spins up a throwaway SQLite database) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run db:push` / `npm run db:seed` | Sync schema / seed planets |

## Layout

```
prisma/schema.prisma   User, Planet, Parcel, Transaction
src/lib/game.ts        Pure economy: rarity, pricing, upgrades, rent accrual
src/lib/economy.ts     Transactional buy / upgrade / collect against the database
src/lib/planets.ts     Seed data for the tradable universe
src/app/api/*          Auth, planets, buy, upgrade, rent collection, ad rewards, leaderboard
src/app/*              System map, planet grid, portfolio, leaderboard, login
```
