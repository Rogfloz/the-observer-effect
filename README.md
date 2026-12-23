# THE OBSERVER EFFECT — From Atom to Infinity

> *You are the universe looking back at itself.*

**[▶ Play the live demo](https://cosmic-brake-le5v0.ship.place/)**

A cinematic browser slot game: 5 reels × 3 rows, 10 paylines, three switchable realms and seven original quantum-themed bonus rounds. Every spin is generated in full before the reels move, settled exactly once, and saved so a reload never debits or pays twice.

> **Free play-money demo.** The game uses demo credits only. There are no purchases, deposits, withdrawals or real money, and credits have no cash value.

## Highlights

### Three switchable realms

| Realm | Feel |
| --- | --- |
| **Mind** | Consciousness, neurons and inner space |
| **Earth** | Nature, matter and the living world |
| **Cosmos** | Stars, galaxies and deep space |

Switching realms changes the look, the symbol names and the soundscape. It never changes the odds.

### Seven original quantum bonus rounds

1. **Perspective** — one board in each realm (Mind, then Earth, then Cosmos), each evaluated on the 10 paylines.
2. **The Observer Effect** — clouds of possibility collapse into symbols that were already decided.
3. **Entangled Symbols** — two cells on different reels are linked and both become wild before the board pays.
4. **Gravity Well** — three rounds of orbiting rings; a ring pays for its best group of matching symbols.
5. **Ego Dissolution** — cluster pays on a 5 × 5 field of connected symbols.
6. **Higgs Boson Bonus** — particle collisions scatter boards rich in Quarks, Neutrinos and wilds, and a detector measures a mass multiplier of ×2, ×3, ×5 or ×10.
7. **Cosmic Mirror** — a zoom from atom to galaxy to neuron, then three boards, each with a guaranteed wild.

An **Explore Features** panel replays any bonus as a preview without touching balances or history.

### Friends league

Signed-out visitors play solo practice in the browser. Signed-in friends can join a server-backed league run by a Master Admin, with approvals, season standings, a previous-season podium and openly displayed payout presets (Tight, Balanced, Generous).

## Tech stack

- **Language:** TypeScript (pnpm workspaces, Node.js 24)
- **Front end:** React + Vite, Tailwind CSS v4, Framer Motion, wouter, TanStack Query, synthesized Web Audio sound
- **API server:** Express 5 with Drizzle ORM on PostgreSQL, Clerk cookie-based auth, OpenAPI contract → generated React Query client and Zod schemas
- **Game engine:** custom `lib/game-engine` package using a cryptographic RNG (`crypto.getRandomValues` in the browser, the server's CSPRNG in the league) with integer rejection sampling so weighted picks are exact; seeded generator for tests and simulations
- **Testing:** Vitest unit tests for the engine, game controllers, saves and league logic; exact payout-math report and seeded million-spin simulations

## Project layout

```
lib/game-engine/          shared engine: config, presets, rng, evaluate, generate, schema, math
  scripts/                math.ts (exact payout report), simulate.ts (seeded simulation)
artifacts/the-observer/   the game: React app, controllers, bonus scenes, audio, league UI
artifacts/api-server/     Express API: league routes, service, seasons, admin
lib/api-spec/             OpenAPI contract
lib/db/                   Drizzle schema (players, seasons, rounds, league settings)
```

Full game documentation (rules, league, architecture, math, tests) is in [`artifacts/the-observer/README.md`](artifacts/the-observer/README.md).

## Run locally

```bash
pnpm install
pnpm --filter @workspace/the-observer run dev     # the game
pnpm --filter @workspace/api-server run dev       # league API (needs DATABASE_URL and Clerk keys)
pnpm --filter @workspace/game-engine run test     # engine tests
pnpm --filter @workspace/game-engine run math     # payout-math report
SPINS=1000000 SEED=demo BET=10 PRESET=balanced pnpm --filter @workspace/game-engine run simulate
pnpm run typecheck
```

Solo practice runs without the API server or database.

---

Built by **Ali Sadehvandi** · [Live demo](https://cosmic-brake-le5v0.ship.place/)
