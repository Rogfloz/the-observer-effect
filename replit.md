# THE OBSERVER EFFECT — From Atom to Infinity

A cinematic browser slot game (5×3, 10 paylines, seven bonus features) played with free demo credits only — no purchases, deposits, withdrawals or real money. Signed-out visitors play solo practice in the browser; signed-in friends play a server-backed friends league run by a Master Admin.

## Run & Operate

- `pnpm --filter @workspace/the-observer run dev` — the game (workflow `artifacts/the-observer: web`, served at `/`)
- `pnpm --filter @workspace/api-server run dev` — league API (workflow `artifacts/api-server: API Server`, served at `/api`)
- `pnpm --filter @workspace/the-observer run test` — game tests (solo controller, league controller, hub, saves)
- `pnpm --filter @workspace/game-engine run test` — engine tests; `run math` / `run simulate` — payout report / seeded simulation (`SPINS`, `SEED`, `BET`, `PRESET` env vars)
- `pnpm --filter @workspace/api-server run test` — league logic tests
- `pnpm --filter @workspace/api-spec run codegen` — regenerate the React Query client and Zod schemas after editing the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push the Drizzle schema to the development database
- `pnpm run typecheck` — full typecheck across all packages

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Game: React + Vite + Tailwind v4, framer-motion, wouter, TanStack Query, Web Audio; Vitest
- League: Express 5, Drizzle + PostgreSQL, Clerk (Replit-managed) with cookie auth, OpenAPI → orval codegen

## Where things live

- `artifacts/the-observer/README.md` — full game documentation (rules, league, architecture, math, tests, limitations)
- `lib/game-engine/src/config.ts` — single source of truth for paytables, weights, bets and features; `presets.ts` — the three payout presets
- `artifacts/the-observer/src/game/` — solo controller (localStorage), league controller, hub that switches modes, rules text
- `artifacts/the-observer/src/league/` — API adapter, membership/admin hooks, bridge from sign-in state to the game
- `artifacts/api-server/src/lib/league/` — league service (spins, seasons, admin), DB helpers, pure logic
- `lib/api-spec/openapi.yaml` — API contract; `lib/db/src/schema/` — players, seasons, season_players, rounds, league_settings

## Architecture decisions

- Every round (including all bonus boards) is generated in full before anything animates; the UI only presents stored results.
- Solo: one versioned localStorage key; settlement steps are idempotent, so reloads and multiple tabs never debit or pay twice.
- League: the server generates the round and debits the bet and credits the full payout in one transaction; the browser animates it and then marks it presented. Rounds left unpresented are explained once on the next visit.
- The first account ever created becomes Master Admin. New accounts are pending until approved.
- A payout preset changes only the base-game Infinity Wild weight; the preset in use and its estimates are shown in the rules for every player.
- The game switches between solo and league only while idle, so a round on screen is never cut off.
- Feature previews use a separate RNG and never touch balances, history or the server.

## Product

- Three cosmetic realities (Mind, Earth, Cosmos), seven bonuses, Explore Features sandbox, session stats, spin history, synthesized audio, reduced-motion support, Space to spin.
- Friends league: own accounts, Master Admin approval, shared season standings with previous podium, payout presets, seasons that reset everyone to 10,000.

## User preferences

- The user asked to rename the game to "The Observer Effect" (internal identifiers such as the `the-observer` slug, package name and storage key were kept).
- The game stays on free demo credits; no real-money deposits or payouts. The Master Admin cannot give or transfer credits.

## Gotchas

- Changing any weight or paytable changes the return: re-run `run math` and `run simulate` for every preset, then update the estimates in `presets.ts` and the README table.
- Development and the published app have separate Clerk users and databases; the first account in each becomes Master Admin. Never leave test users in the database: a leftover test account would become admin.
- Web auth is cookie based; never add bearer tokens in the browser.
- `vite.config.ts` requires `PORT` and `BASE_PATH`, so Vitest uses its own `vitest.config.ts`.
- Tailwind v4: custom classes outside a layer override utilities such as `hidden`; put component classes in `@layer components`. Keep `@layer theme, base, clerk, components, utilities;` first in `index.css` and `tailwindcss({ optimize: false })` so Clerk styles survive production builds.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
