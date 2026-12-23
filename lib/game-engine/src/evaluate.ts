import {
  CLUSTER_MIN_SIZE,
  CLUSTER_PAYTABLE,
  CLUSTER_SIZE_STEPS,
  LINE_PAYTABLE,
  MIN_LINE_MATCH,
  PAYLINES,
  REALITY_SYMBOLS,
  REGULAR_SYMBOLS,
  RING_MIN_MATCH,
  RING_PAYTABLE,
} from './config';
import type {
  BoardResult,
  ClusterWin,
  Grid,
  LineWin,
  Position,
  Reality,
  RealitySymbolId,
  RegularSymbolId,
  RingWin,
  SymbolId,
} from './types';

/**
 * Pure payout evaluation. Nothing here touches randomness or state, so the
 * same board always produces the same wins.
 */

export function isRegularSymbol(symbol: SymbolId): symbol is RegularSymbolId {
  return symbol !== 'wild' && symbol !== 'observer';
}

/** The five tiers that morph between realities (everything regular except Quarks and Neutrinos). */
export function isRealitySymbol(symbol: SymbolId): symbol is RealitySymbolId {
  return (REALITY_SYMBOLS as readonly SymbolId[]).includes(symbol);
}

/** Converts a multiplier into whole credits (all configured multipliers × bets are integers). */
export function creditsFor(multiplier: number, basis: number): number {
  return Math.round(multiplier * basis);
}

export function lineSymbols(grid: Grid, lineIndex: number): SymbolId[] {
  const line = PAYLINES[lineIndex];
  if (!line) throw new RangeError(`Unknown payline ${lineIndex}`);
  return line.map((row, reel) => grid[reel][row]);
}

/**
 * Evaluates one payline. Symbols match left to right from the leftmost reel;
 * wilds substitute for regular symbols (never for the Observer scatter, which
 * ends a run). Only the highest-paying qualifying combination is returned.
 */
export function evaluateLine(grid: Grid, lineIndex: number, lineBet: number): LineWin | null {
  const line = PAYLINES[lineIndex];
  const symbols = lineSymbols(grid, lineIndex);
  let best: LineWin | null = null;
  for (const symbol of REGULAR_SYMBOLS) {
    let count = 0;
    while (count < symbols.length && (symbols[count] === symbol || symbols[count] === 'wild')) count++;
    if (count < MIN_LINE_MATCH) continue;
    const multiplier = LINE_PAYTABLE[symbol][count as 3 | 4 | 5];
    const payout = creditsFor(multiplier, lineBet);
    // REGULAR_SYMBOLS is ordered highest → lowest, so ties keep the higher symbol.
    if (best === null || payout > best.payout) {
      best = {
        lineIndex,
        symbol,
        count,
        positions: line.slice(0, count).map((row, reel) => ({ reel, row })),
        multiplier,
        payout,
      };
    }
  }
  return best;
}

export function evaluateLines(grid: Grid, lineBet: number): { lineWins: LineWin[]; payout: number } {
  const lineWins: LineWin[] = [];
  for (let lineIndex = 0; lineIndex < PAYLINES.length; lineIndex++) {
    const win = evaluateLine(grid, lineIndex, lineBet);
    if (win) lineWins.push(win);
  }
  return { lineWins, payout: lineWins.reduce((sum, win) => sum + win.payout, 0) };
}

export function evaluateBoard(grid: Grid, lineBet: number, reality: Reality): BoardResult {
  const { lineWins, payout } = evaluateLines(grid, lineBet);
  return { reality, grid, lineWins, payout };
}

export function findScatters(grid: Grid): Position[] {
  const positions: Position[] = [];
  grid.forEach((column, reel) =>
    column.forEach((symbol, row) => {
      if (symbol === 'observer') positions.push({ reel, row });
    }),
  );
  return positions;
}

/**
 * Gravity Well ring: pays once when at least RING_MIN_MATCH of the same reality
 * symbol are present (order irrelevant, wilds substitute). A group may consist
 * only of wilds, in which case it pays as the highest symbol. Only the
 * highest-paying group per ring is paid. Rings never hold Quarks or Neutrinos.
 */
export function evaluateRing(symbols: readonly SymbolId[], totalBet: number): RingWin | null {
  const wildIndices: number[] = [];
  symbols.forEach((symbol, index) => {
    if (symbol === 'wild') wildIndices.push(index);
  });
  let best: RingWin | null = null;
  for (const symbol of REALITY_SYMBOLS) {
    const own: number[] = [];
    symbols.forEach((candidate, index) => {
      if (candidate === symbol) own.push(index);
    });
    const count = own.length + wildIndices.length;
    if (count < RING_MIN_MATCH) continue;
    const capped = Math.min(count, 5) as 3 | 4 | 5;
    const multiplier = RING_PAYTABLE[symbol][capped];
    const payout = creditsFor(multiplier, totalBet);
    if (best === null || payout > best.payout) {
      best = {
        symbol,
        count: capped,
        indices: [...own, ...wildIndices].sort((a, b) => a - b),
        multiplier,
        payout,
      };
    }
  }
  return best;
}

export interface Cluster {
  symbol: RegularSymbolId;
  positions: Position[];
}

/**
 * Finds groups of identical regular symbols connected horizontally or
 * vertically (diagonals do not connect). Each group is reported once.
 */
export function findClusters(field: readonly (readonly SymbolId[])[], minSize = CLUSTER_MIN_SIZE): Cluster[] {
  const reels = field.length;
  const rows = reels > 0 ? field[0].length : 0;
  const seen = field.map((column) => column.map(() => false));
  const clusters: Cluster[] = [];
  const neighbours: readonly (readonly [number, number])[] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (let reel = 0; reel < reels; reel++) {
    for (let row = 0; row < rows; row++) {
      if (seen[reel][row]) continue;
      seen[reel][row] = true;
      const symbol = field[reel][row];
      if (!isRegularSymbol(symbol)) continue;

      const positions: Position[] = [];
      const stack: Position[] = [{ reel, row }];
      while (stack.length > 0) {
        const current = stack.pop() as Position;
        positions.push(current);
        for (const [dReel, dRow] of neighbours) {
          const nextReel = current.reel + dReel;
          const nextRow = current.row + dRow;
          if (nextReel < 0 || nextReel >= reels || nextRow < 0 || nextRow >= rows) continue;
          if (seen[nextReel][nextRow] || field[nextReel][nextRow] !== symbol) continue;
          seen[nextReel][nextRow] = true;
          stack.push({ reel: nextReel, row: nextRow });
        }
      }

      if (positions.length >= minSize) {
        positions.sort((a, b) => a.reel - b.reel || a.row - b.row);
        clusters.push({ symbol, positions });
      }
    }
  }
  return clusters;
}

/**
 * Cluster multiplier for the largest CLUSTER_SIZE_STEPS entry that does not exceed `size`.
 * Quarks and Neutrinos never appear in the field and have no cluster pays (0).
 */
export function clusterMultiplier(symbol: RegularSymbolId, size: number): number {
  if (!isRealitySymbol(symbol)) return 0;
  let stepIndex = -1;
  CLUSTER_SIZE_STEPS.forEach((step, index) => {
    if (size >= step) stepIndex = index;
  });
  return stepIndex < 0 ? 0 : CLUSTER_PAYTABLE[symbol][stepIndex];
}

export function evaluateClusters(
  field: readonly (readonly SymbolId[])[],
  totalBet: number,
): { clusters: ClusterWin[]; payout: number } {
  const clusters: ClusterWin[] = findClusters(field)
    .map(({ symbol, positions }) => {
      const multiplier = clusterMultiplier(symbol, positions.length);
      return { symbol, size: positions.length, positions, multiplier, payout: creditsFor(multiplier, totalBet) };
    })
    .filter((cluster) => cluster.multiplier > 0);
  return { clusters, payout: clusters.reduce((sum, cluster) => sum + cluster.payout, 0) };
}
