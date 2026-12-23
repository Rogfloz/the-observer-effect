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
  isValidBet,
  lineBetFor,
  type WeightTable,
} from './config';
import { evaluateBoard, evaluateClusters, evaluateRing, findScatters } from './evaluate';
import { pickDistinct, randomId, randomInt, weightedPick, type Rng } from './rng';
import type {
  BonusResult,
  FeatureId,
  FieldGrid,
  GravityRound,
  Grid,
  HiggsCollision,
  MirrorBoard,
  Position,
  Reality,
  RingResult,
  RoundResult,
  SymbolId,
} from './types';

/**
 * Round generation. A round — base board, trigger, selected feature and every
 * bonus board — is generated completely, up front, from the supplied RNG.
 * Nothing about the outcome depends on timing, animation or player input.
 */

const entryCache = new WeakMap<WeightTable, ReadonlyArray<readonly [SymbolId, number]>>();

export function weightEntries(table: WeightTable): ReadonlyArray<readonly [SymbolId, number]> {
  let entries = entryCache.get(table);
  if (!entries) {
    entries = ALL_SYMBOLS.flatMap((symbol) => {
      const weight = table[symbol] ?? 0;
      return weight > 0 ? [[symbol, weight] as const] : [];
    });
    if (entries.length === 0) throw new Error('Weight table has no positive weights.');
    entryCache.set(table, entries);
  }
  return entries;
}

export function drawSymbol(rng: Rng, table: WeightTable): SymbolId {
  return weightedPick(rng, weightEntries(table));
}

export function generateGrid(rng: Rng, table: WeightTable, reels = REELS, rows = ROWS): Grid {
  const grid: Grid = [];
  for (let reel = 0; reel < reels; reel++) {
    const column: SymbolId[] = [];
    for (let row = 0; row < rows; row++) column.push(drawSymbol(rng, table));
    grid.push(column);
  }
  return grid;
}

export function allPositions(reels = REELS, rows = ROWS): Position[] {
  const positions: Position[] = [];
  for (let reel = 0; reel < reels; reel++) {
    for (let row = 0; row < rows; row++) positions.push({ reel, row });
  }
  return positions;
}

export function sortPositions(positions: readonly Position[]): Position[] {
  return [...positions].sort((a, b) => a.reel - b.reel || a.row - b.row);
}

function cloneGrid(grid: Grid): Grid {
  return grid.map((column) => [...column]);
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function range(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index);
}

/** Selects a bonus using FEATURES[*].weight. */
export function pickFeature(rng: Rng): FeatureId {
  return weightedPick(
    rng,
    FEATURE_ORDER.map((feature) => [feature, FEATURES[feature].weight] as const),
  );
}

/** Feature previews only: adds Observers until the board shows a trigger. */
function ensureScatters(rng: Rng, grid: Grid, count: number): Grid {
  const next = cloneGrid(grid);
  const present = findScatters(next).length;
  if (present >= count) return next;
  const candidates = allPositions().filter(({ reel, row }) => next[reel][row] !== 'observer');
  for (const { reel, row } of pickDistinct(rng, candidates, count - present)) next[reel][row] = 'observer';
  return next;
}

export interface RoundRequest {
  rng: Rng;
  totalBet: number;
  reality: Reality;
  now?: number;
  /**
   * Base-game symbol weights. Defaults to BASE_WEIGHTS (the Balanced payout
   * preset); the friends league passes the table of its active preset. Bonus
   * boards always use their own tables.
   */
  baseWeights?: WeightTable;
  /**
   * Feature previews only — forces a trigger and the given feature. Never used
   * for normal play, so it cannot influence real outcomes or probabilities.
   */
  forceFeature?: FeatureId;
}

export function generateRound(request: RoundRequest): RoundResult {
  const { rng, totalBet, reality, forceFeature } = request;
  if (!isValidBet(totalBet)) throw new RangeError(`Unsupported bet: ${totalBet}`);
  const lineBet = lineBetFor(totalBet);
  const id = randomId(rng);

  let grid = generateGrid(rng, request.baseWeights ?? BASE_WEIGHTS);
  if (forceFeature) grid = ensureScatters(rng, grid, SCATTER_TRIGGER_COUNT);

  const board = evaluateBoard(grid, lineBet, reality);
  const scatterPositions = findScatters(grid);
  const triggered = scatterPositions.length >= SCATTER_TRIGGER_COUNT;
  const feature: FeatureId | null = forceFeature ?? (triggered ? pickFeature(rng) : null);
  const bonus = feature ? generateBonus(feature, rng, totalBet, reality) : null;

  const basePayout = board.payout;
  const bonusPayout = bonus ? bonus.payout : 0;
  return {
    id,
    createdAt: request.now ?? Date.now(),
    reality,
    totalBet,
    lineBet,
    base: { ...board, scatterPositions, triggered },
    feature,
    bonus,
    basePayout,
    bonusPayout,
    totalPayout: basePayout + bonusPayout,
  };
}

export function generateBonus(feature: FeatureId, rng: Rng, totalBet: number, reality: Reality): BonusResult {
  const lineBet = lineBetFor(totalBet);
  switch (feature) {
    case 'perspective': {
      const boards = PERSPECTIVE_REALITIES.map((boardReality) =>
        evaluateBoard(generateGrid(rng, PERSPECTIVE_BOARD_WEIGHTS), lineBet, boardReality),
      );
      return { feature, boards, payout: sum(boards.map((b) => b.payout)) };
    }
    case 'observerEffect': {
      const grid = generateGrid(rng, OBSERVER_EFFECT_BOARD_WEIGHTS);
      const count = weightedPick(rng, OBSERVER_EFFECT_SUPERPOSED_COUNTS);
      const superposed = sortPositions(pickDistinct(rng, allPositions(), count));
      // Final values are fixed here, before any reveal animation exists.
      for (const { reel, row } of superposed) grid[reel][row] = drawSymbol(rng, SUPERPOSITION_WEIGHTS);
      const board = evaluateBoard(grid, lineBet, reality);
      return { feature, superposed, board, payout: board.payout };
    }
    case 'entangled': {
      const initialGrid = generateGrid(rng, ENTANGLED_BOARD_WEIGHTS);
      const [sourceReel, targetReel] = pickDistinct(rng, range(REELS), 2).sort((a, b) => a - b);
      const source: Position = { reel: sourceReel, row: randomInt(rng, ROWS) };
      const target: Position = { reel: targetReel, row: randomInt(rng, ROWS) };
      const finalGrid = cloneGrid(initialGrid);
      finalGrid[source.reel][source.row] = 'wild';
      finalGrid[target.reel][target.row] = 'wild';
      const board = evaluateBoard(finalGrid, lineBet, reality);
      return { feature, initialGrid, source, target, board, payout: board.payout };
    }
    case 'gravityWell': {
      const rounds: GravityRound[] = range(GRAVITY_WELL_ROUNDS).map(() => {
        const rings: RingResult[] = range(RING_COUNT).map(() => {
          const symbols = range(RING_SIZE).map(() => drawSymbol(rng, RING_WEIGHTS));
          return { symbols, win: evaluateRing(symbols, totalBet) };
        });
        return { rings, payout: sum(rings.map((ring) => (ring.win ? ring.win.payout : 0))) };
      });
      return { feature, rounds, payout: sum(rounds.map((round) => round.payout)) };
    }
    case 'egoDissolution': {
      const rounds = range(EGO_DISSOLUTION_ROUNDS).map(() => {
        const field = generateGrid(rng, CLUSTER_WEIGHTS, FIELD_SIZE, FIELD_SIZE) as FieldGrid;
        const { clusters, payout } = evaluateClusters(field, totalBet);
        return { field, clusters, payout };
      });
      return { feature, rounds, payout: sum(rounds.map((round) => round.payout)) };
    }
    case 'cosmicMirror': {
      const boards: MirrorBoard[] = MIRROR_REALITIES.map((boardReality) => {
        const grid = generateGrid(rng, MIRROR_BOARD_WEIGHTS);
        const wildPosition: Position = { reel: randomInt(rng, REELS), row: randomInt(rng, ROWS) };
        grid[wildPosition.reel][wildPosition.row] = 'wild';
        return { ...evaluateBoard(grid, lineBet, boardReality), wildPosition };
      });
      return { feature, boards, payout: sum(boards.map((b) => b.payout)) };
    }
    case 'higgsBoson': {
      // Each collision's mass multiplier and debris board are fixed here, before any animation exists.
      const collisions: HiggsCollision[] = range(HIGGS_COLLISIONS).map(() => {
        const mass = weightedPick(rng, HIGGS_MASS_MULTIPLIERS);
        const board = evaluateBoard(generateGrid(rng, HIGGS_BOARD_WEIGHTS), lineBet, reality);
        return { mass, board, payout: board.payout * mass };
      });
      return { feature, collisions, payout: sum(collisions.map((collision) => collision.payout)) };
    }
    default: {
      const unknown: never = feature;
      throw new Error(`Unknown feature: ${String(unknown)}`);
    }
  }
}
