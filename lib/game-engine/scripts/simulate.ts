/**
 * Seeded Monte Carlo simulation of complete rounds, using the real round
 * generator (the same code the game and the league server run). A cross-check
 * for scripts/math.ts.
 *
 *   pnpm --filter @workspace/game-engine run simulate            # 1,000,000 spins, Balanced
 *   SPINS=200000 SEED=abc BET=20 PRESET=generous pnpm --filter @workspace/game-engine run simulate
 *
 * Results are estimates for a demo configuration; they are not a verified
 * return-to-player figure.
 */
import { FEATURE_ORDER, FEATURES, isValidBet } from '../src/config';
import { generateRound } from '../src/generate';
import { DEFAULT_PAYOUT_PRESET_ID, getPayoutPreset, isPayoutPresetId } from '../src/presets';
import { createSeededRng } from '../src/rng';
import type { FeatureId } from '../src/types';

const SPINS = Number(process.env.SPINS ?? 1_000_000);
const SEED = process.env.SEED ?? 'the-observer-simulation';
const BET = Number(process.env.BET ?? 10);
const PRESET = process.env.PRESET ?? DEFAULT_PAYOUT_PRESET_ID;
if (!isValidBet(BET)) throw new Error(`BET must be one of the configured bets, got ${BET}`);
if (!isPayoutPresetId(PRESET)) throw new Error(`PRESET must be tight, balanced or generous, got ${PRESET}`);
const preset = getPayoutPreset(PRESET);

const rng = createSeededRng(SEED);
let wagered = 0;
let basePaid = 0;
let bonusPaid = 0;
let hits = 0;
let netWins = 0;
let triggers = 0;
let biggest = 0;
let sumSquares = 0;
const featureCount = Object.fromEntries(FEATURE_ORDER.map((f) => [f, 0])) as Record<FeatureId, number>;
const featurePaid = Object.fromEntries(FEATURE_ORDER.map((f) => [f, 0])) as Record<FeatureId, number>;

const started = Date.now();
for (let i = 0; i < SPINS; i++) {
  const round = generateRound({ rng, totalBet: BET, reality: 'cosmos', now: 0, baseWeights: preset.baseWeights });
  wagered += BET;
  basePaid += round.basePayout;
  bonusPaid += round.bonusPayout;
  if (round.totalPayout > 0) hits++;
  if (round.totalPayout > BET) netWins++;
  biggest = Math.max(biggest, round.totalPayout);
  sumSquares += (round.totalPayout / BET) ** 2;
  if (round.feature) {
    triggers++;
    featureCount[round.feature]++;
    featurePaid[round.feature] += round.bonusPayout;
  }
}

const rtp = (basePaid + bonusPaid) / wagered;
const sd = Math.sqrt(sumSquares / SPINS - rtp ** 2);
const pct = (value: number) => `${(value * 100).toFixed(2)}%`;

console.log(
  `THE OBSERVER EFFECT — simulation of ${SPINS.toLocaleString('en-US')} spins at bet ${BET}, ${preset.name} preset (seed "${SEED}", ${((Date.now() - started) / 1000).toFixed(1)}s)\n`,
);
console.log(`Estimated total return  ${pct(rtp)}  (±${pct(1.96 * (sd / Math.sqrt(SPINS)))} at 95%)`);
console.log(`  base game             ${pct(basePaid / wagered)}`);
console.log(`  bonuses               ${pct(bonusPaid / wagered)}`);
console.log(`Any payout              ${pct(hits / SPINS)} of spins`);
console.log(`Payout above the bet    ${pct(netWins / SPINS)} of spins`);
console.log(`Bonus frequency         1 in ${(SPINS / Math.max(1, triggers)).toFixed(1)} spins`);
console.log(`Biggest round           ${(biggest / BET).toFixed(1)}× bet`);
console.log(`Std deviation per spin  ${sd.toFixed(2)}× bet\n`);
console.log('Feature           count    avg bonus');
for (const feature of FEATURE_ORDER) {
  const count = featureCount[feature];
  console.log(
    `${FEATURES[feature].name.padEnd(18)}${String(count).padStart(5)}  ${count ? `${(featurePaid[feature] / count / BET).toFixed(2)}× bet` : '—'}`,
  );
}
