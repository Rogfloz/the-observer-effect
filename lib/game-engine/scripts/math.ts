/**
 * Payout-math report for THE OBSERVER EFFECT (src/config.ts, src/presets.ts).
 *
 *   pnpm --filter @workspace/game-engine run math
 *   FIELDS=100000 pnpm --filter @workspace/game-engine run math   # fewer Ego Dissolution samples
 *
 * Everything that can be enumerated exactly is (see src/math.ts). Ego
 * Dissolution cluster pays are estimated by Monte Carlo with a seeded RNG.
 * All figures are expressed as multiples of the total bet.
 *
 * These are estimates of a demo configuration. They have not been
 * independently verified and are not a certified return-to-player figure.
 */
import { BASE_WEIGHTS, FEATURE_ORDER, FEATURES } from '../src/config';
import { combinePayoutMath, computeBaseGameMath, computeBonusMath } from '../src/math';
import { PAYOUT_PRESETS } from '../src/presets';

const FIELDS = Number(process.env.FIELDS ?? 400_000);
const bonus = computeBonusMath({ egoSamples: FIELDS });
const balanced = combinePayoutMath(computeBaseGameMath(BASE_WEIGHTS), bonus);

const pct = (value: number) => `${(value * 100).toFixed(2)}%`;
const x = (value: number) => `${value.toFixed(2)}× bet`;

console.log('THE OBSERVER EFFECT — payout math (estimate, not verified)\n');
console.log('Default configuration (the Balanced preset)');
console.log(`Base game return        ${pct(balanced.baseReturn)}`);
console.log(`Observer per cell       ${pct(balanced.pScatter)}`);
console.log(`Bonus trigger           ${pct(balanced.pTrigger)}  (about 1 in ${(1 / balanced.pTrigger).toFixed(1)} spins)`);
console.log(`Average bonus value     ${x(balanced.averageBonus)}`);
console.log(`Bonus return            ${pct(balanced.bonusReturn)}`);
console.log(`Estimated total return  ${pct(balanced.totalReturn)}\n`);
console.log('Feature           weight   share    avg value     return share');
for (const feature of FEATURE_ORDER) {
  const share = bonus.featureShare[feature];
  console.log(
    `${FEATURES[feature].name.padEnd(18)}${String(FEATURES[feature].weight).padStart(6)}  ${pct(share).padStart(7)}  ${x(bonus.featureValue[feature]).padStart(11)}  ${pct(balanced.pTrigger * share * bonus.featureValue[feature]).padStart(10)}`,
  );
}
console.log(`\nHiggs Boson: expected mass ×${bonus.higgs.expectedMass.toFixed(2)}, one debris board ${x(bonus.higgs.debrisBoardValue)}.`);
const ego = bonus.egoField;
console.log(
  `Ego Dissolution field: mean ${ego.mean.toFixed(4)}× bet per round (±${(1.96 * ego.standardError).toFixed(4)} at 95%), ${pct(ego.payingShare)} of fields pay, ${ego.samples.toLocaleString('en-US')} seeded samples.`,
);

console.log('\nFriends-league payout presets (only the base-game wild weight changes)\n');
console.log('Preset     wild   base      bonus     total     bonus chance     stated');
for (const preset of PAYOUT_PRESETS) {
  const math = combinePayoutMath(computeBaseGameMath(preset.baseWeights), bonus);
  console.log(
    `${preset.name.padEnd(10)}${String(preset.wildWeight).padStart(5)}  ${pct(math.baseReturn).padStart(7)}  ${pct(math.bonusReturn).padStart(8)}  ${pct(math.totalReturn).padStart(8)}  1 in ${(1 / math.pTrigger).toFixed(1).padEnd(10)}  ${pct(preset.estimatedReturn)}`,
  );
}
