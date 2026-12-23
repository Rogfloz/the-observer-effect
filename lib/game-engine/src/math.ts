/**
 * Payout mathematics for THE OBSERVER EFFECT's configuration.
 *
 * Everything that can be enumerated exactly is (base game, Perspective,
 * Observer Effect, Entangled, Gravity Well, Cosmic Mirror, Higgs Boson,
 * trigger chance). Ego Dissolution cluster pays are estimated by Monte Carlo
 * with a seeded RNG. All values are multiples of the total bet.
 *
 * Bonus boards use their own weight tables, so bonus values do not depend on
 * the base-game table: a payout preset changes only the base return and the
 * trigger chance.
 *
 * These are estimates of a demo configuration. They have not been
 * independently verified and are not a certified return-to-player figure.
 */
import {
  ALL_SYMBOLS,
  BASE_WEIGHTS,
  CLUSTER_WEIGHTS,
  EGO_DISSOLUTION_ROUNDS,
  ENTANGLED_BOARD_WEIGHTS,
  FEATURE_ORDER,
  FEATURES,
  FIELD_SIZE,
  GRAVITY_WELL_ROUNDS,
  HIGGS_BOARD_WEIGHTS,
  HIGGS_COLLISIONS,
  HIGGS_MASS_MULTIPLIERS,
  MIRROR_BOARD_WEIGHTS,
  MIRROR_REALITIES,
  OBSERVER_EFFECT_BOARD_WEIGHTS,
  OBSERVER_EFFECT_SUPERPOSED_COUNTS,
  PERSPECTIVE_BOARD_WEIGHTS,
  PERSPECTIVE_REALITIES,
  REELS,
  RING_COUNT,
  RING_SIZE,
  RING_WEIGHTS,
  ROWS,
  SCATTER_TRIGGER_COUNT,
  SUPERPOSITION_WEIGHTS,
  type WeightTable,
} from './config';
import { evaluateClusters, evaluateLine, evaluateRing } from './evaluate';
import { generateGrid } from './generate';
import { createSeededRng } from './rng';
import type { FeatureId, Grid, SymbolId } from './types';

type Distribution = ReadonlyArray<readonly [SymbolId, number]>;

const CELLS = REELS * ROWS;
const WILD_ONLY: Distribution = [['wild', 1]];
/** Payline index 1 runs along the top row, so a test line can be written into row 0 of a scratch grid. */
const TOP_LINE = 1;

function distribution(table: WeightTable): Distribution {
  const total = ALL_SYMBOLS.reduce((sum, symbol) => sum + (table[symbol] ?? 0), 0);
  return ALL_SYMBOLS.filter((symbol) => (table[symbol] ?? 0) > 0).map((symbol) => [symbol, (table[symbol] ?? 0) / total] as const);
}

function lineMultiplier(symbols: readonly SymbolId[]): number {
  const grid: Grid = symbols.map((symbol) => [symbol, 'flare', 'flare']);
  return evaluateLine(grid, TOP_LINE, 1)?.multiplier ?? 0;
}

/** Exact expected line multiplier (× line bet) when each of the 5 cells has its own distribution. */
function expectedLine(cells: readonly Distribution[]): number {
  let expected = 0;
  const symbols: SymbolId[] = new Array(cells.length);
  const walk = (index: number, probability: number) => {
    if (index === cells.length) {
      expected += probability * lineMultiplier(symbols);
      return;
    }
    for (const [symbol, p] of cells[index]) {
      symbols[index] = symbol;
      walk(index + 1, probability * p);
    }
  };
  walk(0, 1);
  return expected;
}

function expectedRing(dist: Distribution): number {
  let expected = 0;
  const symbols: SymbolId[] = new Array(RING_SIZE);
  const walk = (index: number, probability: number) => {
    if (index === RING_SIZE) {
      // Evaluated at the smallest real bet so group selection matches the game exactly.
      expected += probability * (evaluateRing(symbols, 10)?.multiplier ?? 0);
      return;
    }
    for (const [symbol, p] of dist) {
      symbols[index] = symbol;
      walk(index + 1, probability * p);
    }
  };
  walk(0, 1);
  return expected;
}

function binomial(n: number, k: number): number {
  let result = 1;
  for (let i = 1; i <= k; i++) result = (result * (n - k + i)) / i;
  return result;
}

function variance(values: readonly number[], mean: number): number {
  return values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(1, values.length - 1);
}

/* ----------------------------------------------------------------------------
 * Base game
 * ------------------------------------------------------------------------- */

export interface BaseGameMath {
  /** Expected base-game payout per spin, in total bets (exact). */
  baseReturn: number;
  /** Chance that one cell shows the Observer scatter. */
  pScatter: number;
  /** Chance that a spin triggers a bonus: 3 or more scatters among 15 independent cells (exact). */
  pTrigger: number;
}

export function computeBaseGameMath(weights: WeightTable = BASE_WEIGHTS): BaseGameMath {
  const base = distribution(weights);
  // Every payline has the same distribution, and 10 lines × line bet = total bet.
  const baseReturn = expectedLine(Array(REELS).fill(base));
  const pScatter = base.find(([symbol]) => symbol === 'observer')?.[1] ?? 0;
  let pTrigger = 0;
  for (let k = SCATTER_TRIGGER_COUNT; k <= CELLS; k++) {
    pTrigger += binomial(CELLS, k) * pScatter ** k * (1 - pScatter) ** (CELLS - k);
  }
  return { baseReturn, pScatter, pTrigger };
}

/* ----------------------------------------------------------------------------
 * Bonuses
 * ------------------------------------------------------------------------- */

export interface BonusMath {
  /** Expected payout of each bonus, in total bets. */
  featureValue: Record<FeatureId, number>;
  /** Expected payout of a triggered bonus (weighted by feature weights), in total bets. */
  averageBonus: number;
  /** Each feature's share of triggers. */
  featureShare: Record<FeatureId, number>;
  higgs: { expectedMass: number; debrisBoardValue: number };
  egoField: { mean: number; standardError: number; payingShare: number; samples: number };
}

export interface BonusMathOptions {
  /** Monte Carlo samples for Ego Dissolution fields. Default 400,000. */
  egoSamples?: number;
  seed?: string;
}

export function computeBonusMath(options: BonusMathOptions = {}): BonusMath {
  const perspectiveBoard = distribution(PERSPECTIVE_BOARD_WEIGHTS);
  const observerBoard = distribution(OBSERVER_EFFECT_BOARD_WEIGHTS);
  const entangledBoard = distribution(ENTANGLED_BOARD_WEIGHTS);
  const superposition = distribution(SUPERPOSITION_WEIGHTS);
  const mirror = distribution(MIRROR_BOARD_WEIGHTS);
  const ring = distribution(RING_WEIGHTS);
  const higgsBoard = distribution(HIGGS_BOARD_WEIGHTS);
  const massWeightTotal = HIGGS_MASS_MULTIPLIERS.reduce((sum, [, weight]) => sum + weight, 0);
  const expectedMass = HIGGS_MASS_MULTIPLIERS.reduce((sum, [mass, weight]) => sum + (mass * weight) / massWeightTotal, 0);
  const debrisBoardValue = expectedLine(Array(REELS).fill(higgsBoard));

  // One board = 10 lines × line bet = E[line multiplier] total bets.
  const observerEffect = (() => {
    // k positions out of 15 are superposed, uniformly. For a line, each subset S of its 5 cells is
    // exactly the superposed part of the line with probability C(10, k − |S|) / C(15, k).
    const totalWeight = OBSERVER_EFFECT_SUPERPOSED_COUNTS.reduce((sum, [, w]) => sum + w, 0);
    let value = 0;
    for (const [k, weight] of OBSERVER_EFFECT_SUPERPOSED_COUNTS) {
      for (let mask = 0; mask < 1 << REELS; mask++) {
        const size = [0, 1, 2, 3, 4].filter((bit) => mask & (1 << bit)).length;
        if (size > k || k - size > CELLS - REELS) continue;
        const p = binomial(CELLS - REELS, k - size) / binomial(CELLS, k);
        const cells = [0, 1, 2, 3, 4].map((bit) => (mask & (1 << bit) ? superposition : observerBoard));
        value += (weight / totalWeight) * p * expectedLine(cells);
      }
    }
    return value;
  })();

  const entangled = (() => {
    // Source and target reels: a uniformly chosen pair (a < b); each lands on a given line with chance 1/ROWS.
    let value = 0;
    let pairs = 0;
    for (let a = 0; a < REELS; a++) {
      for (let b = a + 1; b < REELS; b++) {
        pairs++;
        for (const sourceOn of [true, false]) {
          for (const targetOn of [true, false]) {
            const p = (sourceOn ? 1 / ROWS : 1 - 1 / ROWS) * (targetOn ? 1 / ROWS : 1 - 1 / ROWS);
            const cells = [0, 1, 2, 3, 4].map((reel) =>
              (reel === a && sourceOn) || (reel === b && targetOn) ? WILD_ONLY : entangledBoard,
            );
            value += p * expectedLine(cells);
          }
        }
      }
    }
    return value / pairs;
  })();

  const cosmicMirror = (() => {
    // One wild at a uniformly random cell: on a given line it sits at line cell i with chance 1/15 each.
    const none = expectedLine(Array(REELS).fill(mirror));
    let withWild = 0;
    for (let i = 0; i < REELS; i++) withWild += expectedLine([0, 1, 2, 3, 4].map((reel) => (reel === i ? WILD_ONLY : mirror)));
    const perBoard = ((CELLS - REELS) / CELLS) * none + (1 / CELLS) * withWild;
    return MIRROR_REALITIES.length * perBoard;
  })();

  // Ego Dissolution: cluster pays on a 5 × 5 field, estimated by seeded Monte Carlo.
  const samples = options.egoSamples ?? 400_000;
  const rng = createSeededRng(options.seed ?? 'ego-dissolution-math');
  const fieldPays: number[] = new Array(samples);
  let payingFields = 0;
  for (let i = 0; i < samples; i++) {
    const field = generateGrid(rng, CLUSTER_WEIGHTS, FIELD_SIZE, FIELD_SIZE);
    const { clusters } = evaluateClusters(field, 1);
    const pay = clusters.reduce((sum, cluster) => sum + cluster.multiplier, 0);
    if (clusters.length > 0) payingFields++;
    fieldPays[i] = pay;
  }
  const fieldMean = fieldPays.reduce((sum, value) => sum + value, 0) / samples;
  const standardError = Math.sqrt(variance(fieldPays, fieldMean) / samples);

  const featureValue: Record<FeatureId, number> = {
    perspective: PERSPECTIVE_REALITIES.length * expectedLine(Array(REELS).fill(perspectiveBoard)),
    observerEffect,
    entangled,
    gravityWell: GRAVITY_WELL_ROUNDS * RING_COUNT * expectedRing(ring),
    egoDissolution: EGO_DISSOLUTION_ROUNDS * fieldMean,
    cosmicMirror,
    // The mass is drawn independently of the board, so E[board × mass] = E[board] × E[mass].
    higgsBoson: HIGGS_COLLISIONS * expectedMass * debrisBoardValue,
  };

  const weightTotal = FEATURE_ORDER.reduce((sum, feature) => sum + FEATURES[feature].weight, 0);
  const featureShare = Object.fromEntries(
    FEATURE_ORDER.map((feature) => [feature, FEATURES[feature].weight / weightTotal]),
  ) as Record<FeatureId, number>;
  const averageBonus = FEATURE_ORDER.reduce((sum, feature) => sum + featureShare[feature] * featureValue[feature], 0);

  return {
    featureValue,
    averageBonus,
    featureShare,
    higgs: { expectedMass, debrisBoardValue },
    egoField: { mean: fieldMean, standardError, payingShare: payingFields / samples, samples },
  };
}

/* ----------------------------------------------------------------------------
 * Totals
 * ------------------------------------------------------------------------- */

export interface PayoutMath extends BaseGameMath {
  averageBonus: number;
  /** pTrigger × averageBonus. */
  bonusReturn: number;
  /** baseReturn + bonusReturn — the estimated long-run return per credit bet. */
  totalReturn: number;
}

export function combinePayoutMath(base: BaseGameMath, bonus: Pick<BonusMath, 'averageBonus'>): PayoutMath {
  const bonusReturn = base.pTrigger * bonus.averageBonus;
  return { ...base, averageBonus: bonus.averageBonus, bonusReturn, totalReturn: base.baseReturn + bonusReturn };
}
