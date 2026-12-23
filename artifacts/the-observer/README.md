# THE OBSERVER EFFECT — From Atom to Infinity

A cinematic browser slot game played with **free demo credits only**. There are no purchases, deposits, withdrawals, crypto or real money, and credits have no cash value.

*You are the universe looking back at itself.*

## Run it

All commands run from the repository root.

| Command | What it does |
| --- | --- |
| `pnpm --filter @workspace/the-observer run dev` | Game development server (Replit runs this for the preview) |
| `pnpm --filter @workspace/api-server run dev` | League API server (accounts, standings, server-settled rounds) |
| `pnpm --filter @workspace/the-observer run test` | Game unit tests: solo controller, league controller, saves (Vitest) |
| `pnpm --filter @workspace/game-engine run test` | Engine unit tests: paylines, bonuses, presets, round validation |
| `pnpm --filter @workspace/api-server run test` | League logic tests: names, balances, rankings |
| `pnpm --filter @workspace/the-observer run typecheck` | TypeScript check for the game |
| `pnpm --filter @workspace/game-engine run math` | Payout-math report for every payout preset |
| `SPINS=1000000 SEED=demo BET=10 PRESET=balanced pnpm --filter @workspace/game-engine run simulate` | Simulates spins through the real engine |
| `pnpm --filter @workspace/the-observer run build` | Production build (static files) |

## How to play

- **The board:** 5 reels × 3 rows, 10 fixed paylines. Total bets are 10, 20, 50 or 100; the line bet is one tenth of the total.
- **Starting credits:** 10,000 demo credits. In solo practice you can reset to 10,000 at any time, for free. In the friends league everyone starts each season with 10,000 and balances only reset when a new season starts.
- **Line wins:** at least 3 matching symbols from the leftmost reel. Only the best combination on each line pays.
- **Infinity Wild:** substitutes for any regular symbol. A line of only wilds pays as the top symbol.
- **The Observer (scatter):** never substituted. 3 or more anywhere trigger one bonus and pay nothing on their own.
- **Realities (Mind, Earth, Cosmos):** change the look, the symbol names and the sound. They never change the odds.
- **Quarks and Neutrinos:** the two lowest-paying symbols are fundamental particles. They look the same in every reality and appear only in the base game and the Higgs Boson Bonus, so they have no ring or cluster pays.
- **Keyboard:** Space spins (or skips to the next spin when a result is showing). In bonuses, Enter steps forward and Escape skips to the totals.

### The seven bonuses

Each trigger awards one bonus, chosen by fixed weights (shown in brackets). Every board, ring and field is generated before anything animates.

1. **Perspective** (20): one board in each reality (Mind, then Earth, then Cosmos), each evaluated once on the 10 paylines.
2. **The Observer Effect** (20): one board in which 4–6 cells start as clouds of possibility and resolve into symbols that were already decided.
3. **Entangled Symbols** (20): two cells on different reels are linked and both become wild before the board pays.
4. **Gravity Well** (15): three rounds of three rings with five symbols each. A ring pays once for its best group of 3 or more of the same symbol (order does not matter), multiplied by the total bet.
5. **Ego Dissolution** (15): three rounds on a 5 × 5 field of regular symbols. Groups of 5 or more connected horizontally or vertically pay from the cluster table × total bet; diagonals do not connect.
6. **Cosmic Mirror** (10): a zoom from atom to galaxy to neuron, then three boards (Mind, Earth, Cosmos), each with exactly one guaranteed wild.
7. **Higgs Boson Bonus** (15): three collisions in the triggering reality. Each scatters a fresh board rich in Quarks, Neutrinos and wilds, and a detector measures a mass of ×2 (45%), ×3 (30%), ×5 (18%) or ×10 (7%). The collision pays its line wins × that mass.

The **Explore Features** panel replays any bonus as a preview. Previews use their own random number generator. They never touch your balance, history, statistics, saved data, or the random numbers used for real spins.

## Friends league

Signed-out visitors play **solo practice**: rounds are generated in the browser and saved in `localStorage`. Signing in joins the **friends league**:

- **Accounts:** each friend signs in with their own account. The first account ever created becomes the **Master Admin**. Development and the published app have separate accounts and data, so each gets its own Master Admin.
- **Approval:** new accounts wait as join requests until the Master Admin approves them. Pending and removed players can keep playing solo practice. Removed players can be restored.
- **Standings:** approved players share one leaderboard for the current season, ranked by balance. Players who have not spun yet are listed last. The previous season's top three are shown as a podium.
- **Payout presets:** the Master Admin picks Tight, Balanced or Generous. The preset in use is the same for every player, applies from the next spin, and is shown in the Rules and Paytable for everyone.
- **Seasons:** the Master Admin can start a new season. Every approved player goes back to 10,000 credits and season statistics and history start over.
- **Server-settled rounds:** a league spin is generated by the API server with a cryptographic RNG and saved in one database transaction that debits the bet and credits the full payout. The browser then animates the stored result. If the page closes mid-round, nothing is lost or paid twice; a notice explains the round on the next visit.
- **No real money:** there is no way to buy, transfer, top up or cash out credits, and the Master Admin cannot give credits to anyone.

## How it works

```
lib/game-engine/          shared engine: config, presets, rng, evaluate, generate, schema (round validation), math
  scripts/                math.ts (exact payout report), simulate.ts (seeded simulation)
artifacts/the-observer/
  src/game/               solo controller + saves, league controller, hub (switches modes while idle), rules
  src/league/             API adapter, membership and admin hooks, bridge from sign-in state to the game
  src/audio/              synthesized Web Audio sound effects and ambience
  src/scenes/             bonus presentation (BonusStage + one scene per feature)
  src/components/, src/pages/, src/hooks/, src/theme/   screens, panels, controls, colour tokens
artifacts/api-server/     Express + Drizzle: league routes, service (spins, seasons, admin), store
```

- **State machine:** `idle → spinning → baseResult → (bonus → settlement) → idle`. Actions outside their phase are ignored, so double clicks and held keys cannot start or settle anything twice.
- **Outcome first:** `spin()` generates the whole round, including every bonus board, before the reels move. The bet debit and the round are saved together in one write, and the screen only presents the stored result.
- **Randomness:** solo play uses the browser's `crypto.getRandomValues` and league play uses the server's cryptographic RNG, both with rejection sampling, so weighted picks are exact. Tests and simulations use a seeded sfc32 generator.
- **Saved data (solo):** a single versioned `localStorage` key (`the-observer.save`, version 1), validated with Zod and re-read before every change. Damaged storage is repaired section by section, with a visible notice for each repair.
- **Exactly-once settlement:** the saved round records how far settlement got (`spinning`, `baseSettled` or `bonusSettled`). Payouts are applied by idempotent steps keyed on that stage.
  - **After a reload:** an unfinished round is settled exactly once and a notice explains what was paid.
  - **Other tabs:** a round left open in another tab is settled before a new spin, and the stale tab abandons its round without paying.
  - **Damaged round:** if a saved round has been damaged or tampered with before paying anything, its bet is refunded.
- **Honest labels:** a payout below the bet reads "Returned X of Y", with no celebration. Win banners appear only when the payout is above the bet, and their size scales with the multiple (big at 10×, epic at 40×).

## Payout math (estimate)

These figures are calculated and simulated by the game itself. They are estimates, not independently verified or certified return-to-player figures.

A payout preset changes only the Infinity Wild's weight in the base game. Paytables, bonus boards and the Observer scatter weight are the same in every preset. Solo practice always uses Balanced.

| Preset | Infinity Wild weight | Estimated return | Spins that pay something | Bonus frequency |
| --- | --- | --- | --- | --- |
| Tight | 37 | about 90.2% | about 37% | about 1 in 60 spins |
| Balanced | 42 | about 95.2% | about 38% | about 1 in 61 spins |
| Generous | 45 | about 98.4% | about 39% | about 1 in 62 spins |

- **Exact calculation** (`run math`), Balanced: 95.23% total, made up of 62.51% from the base game and 32.71% from bonuses. A bonus pays about 20× the bet on average. Ego Dissolution's contribution is a Monte Carlo estimate.
- **Simulation** of 1,000,000 Balanced spins (`run simulate`): 94.93% (±0.86%). 38% of spins return something and 16% return more than the bet.

## Accessibility

- Every control is reachable by keyboard and has a visible focus ring. Space spins.
- The bonus stage is a modal dialog that holds focus while open; its intro waits for the player once they interact with it.
- Results, line wins and bonus totals are announced through `aria-live` regions.
- Reduced motion (system setting, or forced on or off in Settings) replaces zooms, spins and rotations with short fades. Nothing flashes.
- Sound is synthesized with Web Audio, starts only after a user gesture, and can be muted or turned down; ambience is optional.

## Tests

Vitest suites in `lib/game-engine` (engine), `artifacts/the-observer/src/game/__tests__/` (solo and league controllers) and `artifacts/api-server` (league logic) cover:

- **Paylines:** shapes, wild substitution, scatters breaking a line, a line of wilds, best-combination selection, and Quark and Neutrino lines.
- **Rings and clusters:** order independence, wilds, only the highest ring group paying, orthogonal-only clusters, separate clusters paying separately, size steps, and particles never paying as clusters.
- **Round invariants:** checked over 40,000 seeded rounds and 150 forced rounds per bonus. These cover trigger consistency, no scatters on bonus boards, Entangled source before target with both cells wild, exactly one Mirror wild, Higgs collisions paying board × an allowed mass, particles kept out of rings and fields, payout sums, and whole-credit payouts at every bet.
- **Credits:** exactly one debit and one credit per round, and reload recovery at each stage, including a second reload and the stale tab.
- **Previews and storage:** preview isolation (storage unchanged byte for byte, and the game's random sequence unaffected), plus malformed, tampered, blocked and full storage. Saved rounds of every bonus restore exactly, tampered Higgs masses are rejected, and statistics saved before the Higgs Boson Bonus existed still load.
- **Labels and RNG:** honest outcome labels and the random helpers.
- **Payout presets:** every preset keeps payouts whole and changes only the wild weight; rounds are validated before they are shown or stored.
- **League play:** the reels wait for the server, payouts are revealed progressively and end at the server balance, snapshots that arrive mid-round wait until it ends, stale snapshots are ignored, new seasons reset the view, interrupted rounds are explained once, and modes only switch while idle.
- **League logic:** display names, balance updates and rankings (ties share a rank; players without spins are listed last).

## Limitations

- **Unverified return:** the ~95% return is an estimate from the calculation and simulation, not a certified figure.
- **Browser-only solo saves:** solo practice lives in this browser's `localStorage`. Clearing site data resets it, and nothing syncs between devices. League balances are stored on the server.
- **League history:** the server keeps each player's latest 50 rounds per season.
- **Last-writer-wins across tabs:** two tabs changing settings at the same instant can overwrite each other's settings. Credits are still never paid twice.
- **Smoothness depends on the device:** animation is tuned for modern browsers and may stutter on low-end devices; reduced motion helps.
- **Long Cosmic Mirror:** at full motion its zoom intro runs about 17 seconds. "Skip intro" shortens it.
- **"Last win" timing:** the balance is credited when the reels stop, but "Last win" updates only when the whole round (including any bonus) finishes.
- **Phone header:** Sound and History are not in the phone header; both are in the Settings drawer.
