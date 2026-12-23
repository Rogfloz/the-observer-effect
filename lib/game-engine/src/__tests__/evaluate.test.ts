import { describe, expect, it } from 'vitest';
import { CLUSTER_PAYTABLE, INTRO_GRID, LINE_PAYTABLE, PAYLINES, RING_PAYTABLE } from '../config';
import { clusterMultiplier, evaluateBoard, evaluateClusters, evaluateLine, evaluateRing, findClusters, findScatters } from '../evaluate';
import type { SymbolId } from '../types';
import { board, checkerField, field } from './helpers';

describe('paylines', () => {
  it('defines ten distinct five-reel paylines inside the 3-row board', () => {
    expect(PAYLINES).toHaveLength(10);
    for (const line of PAYLINES) {
      expect(line).toHaveLength(5);
      for (const row of line) expect([0, 1, 2]).toContain(row);
    }
    expect(new Set(PAYLINES.map((line) => line.join(','))).size).toBe(10);
  });

  it('pays five of a kind on the middle line as multiplier × line bet', () => {
    const grid = board(['I R L C R', 'F F F F F', 'R I C L I']);
    expect(evaluateLine(grid, 0, 2)).toMatchObject({
      lineIndex: 0,
      symbol: 'filament',
      count: 5,
      multiplier: LINE_PAYTABLE.filament[5],
      payout: LINE_PAYTABLE.filament[5] * 2,
      positions: [0, 1, 2, 3, 4].map((reel) => ({ reel, row: 1 })),
    });
  });

  it('only counts matches that start on the leftmost reel', () => {
    expect(evaluateLine(board(['R R R R R', 'I C C C C', 'R R R R R']), 0, 1)).toBeNull();
  });

  it('stops counting at the first symbol that does not match', () => {
    expect(evaluateLine(board(['R R R R R', 'C C I C C', 'R R R R R']), 0, 1)).toBeNull();
    expect(evaluateLine(board(['R R R R R', 'C C C I C', 'R R R R R']), 0, 1)).toMatchObject({ symbol: 'crown', count: 3 });
  });

  it('lets wilds substitute for regular symbols', () => {
    const win = evaluateLine(board(['R R R R R', 'W C C I R', 'R R R R R']), 0, 5);
    expect(win).toMatchObject({ symbol: 'crown', count: 3, payout: LINE_PAYTABLE.crown[3] * 5 });
    expect(win?.positions).toEqual([0, 1, 2].map((reel) => ({ reel, row: 1 })));
  });

  it('never lets wilds substitute for the Observer scatter, which breaks a line', () => {
    expect(evaluateLine(board(['R R R R R', 'C C O C C', 'R R R R R']), 0, 1)).toBeNull();
    expect(evaluateLine(board(['R R R R R', 'O W W C C', 'R R R R R']), 0, 1)).toBeNull();
    expect(evaluateLine(board(['R R R R R', 'W W O C C', 'R R R R R']), 0, 1)).toBeNull();
  });

  it('pays a line made only of wilds as the highest symbol', () => {
    expect(evaluateLine(board(['R R R R R', 'W W W W W', 'R R R R R']), 0, 1)).toMatchObject({
      symbol: 'filament',
      count: 5,
      payout: LINE_PAYTABLE.filament[5],
    });
  });

  it('pays only the highest-paying combination on a line', () => {
    // Iris × 5 (wilds included) beats Filament × 3 made of the three wilds.
    expect(evaluateLine(board(['R R R R R', 'W W W I I', 'R R R R R']), 0, 1)).toMatchObject({
      symbol: 'iris',
      count: 5,
      payout: LINE_PAYTABLE.iris[5],
    });
    // Equal payouts keep the higher symbol.
    expect(LINE_PAYTABLE.filament[3]).toBe(LINE_PAYTABLE.flare[5]);
    expect(evaluateLine(board(['I I I I I', 'W W W R R', 'I I I I I']), 0, 1)).toMatchObject({ symbol: 'filament', count: 3 });
  });

  it('follows each payline shape', () => {
    // Line 4 (index 3) is the V: rows 0, 1, 2, 1, 0.
    const grid = board(['L I R C F', 'R L I F C', 'I R L R I']);
    expect(evaluateLine(grid, 3, 1)).toMatchObject({
      symbol: 'lattice',
      count: 3,
      positions: [
        { reel: 0, row: 0 },
        { reel: 1, row: 1 },
        { reel: 2, row: 2 },
      ],
    });
  });

  it('adds every line win on a board and scales with the line bet', () => {
    const full = board(['F F F F F', 'F F F F F', 'F F F F F']);
    const atOne = evaluateBoard(full, 1, 'cosmos');
    expect(atOne.lineWins).toHaveLength(10);
    expect(atOne.payout).toBe(10 * LINE_PAYTABLE.filament[5]);
    expect(evaluateBoard(full, 10, 'cosmos').payout).toBe(100 * LINE_PAYTABLE.filament[5]);
  });

  it('pays Quarks and Neutrinos as the two lowest tiers, with wilds substituting', () => {
    const quarks = board(['Q Q W Q R', 'I L C F I', 'R I L C N']);
    expect(evaluateLine(quarks, 1, 3)).toMatchObject({ symbol: 'quark', count: 4, payout: LINE_PAYTABLE.quark[4] * 3 });
    const neutrinos = board(['C L I F R', 'N N N N N', 'R I L C F']);
    expect(evaluateLine(neutrinos, 0, 2)).toMatchObject({ symbol: 'neutrino', count: 5, payout: LINE_PAYTABLE.neutrino[5] * 2 });
    // Every reality tier outpays both particles, and Quarks outpay Neutrinos.
    for (const n of [3, 4, 5] as const) {
      expect(LINE_PAYTABLE.flare[n]).toBeGreaterThanOrEqual(LINE_PAYTABLE.quark[n]);
      expect(LINE_PAYTABLE.quark[n]).toBeGreaterThanOrEqual(LINE_PAYTABLE.neutrino[n]);
    }
    expect(LINE_PAYTABLE.quark[5]).toBeGreaterThan(LINE_PAYTABLE.neutrino[5]);
  });

  it('finds Observer scatters anywhere on the board', () => {
    const grid = board(['O R L C R', 'F I O F I', 'R I C L O']);
    expect(findScatters(grid)).toEqual([
      { reel: 0, row: 0 },
      { reel: 2, row: 1 },
      { reel: 4, row: 2 },
    ]);
  });

  it('uses an intro board that shows no wins and no trigger', () => {
    const result = evaluateBoard(INTRO_GRID, 1, 'cosmos');
    expect(result.lineWins).toEqual([]);
    expect(result.payout).toBe(0);
    expect(findScatters(INTRO_GRID).length).toBeLessThan(3);
  });
});

describe('Gravity Well rings', () => {
  it('pays three of a kind in a ring as multiplier × total bet', () => {
    expect(evaluateRing(['crown', 'crown', 'crown', 'iris', 'flare'], 20)).toEqual({
      symbol: 'crown',
      count: 3,
      indices: [0, 1, 2],
      multiplier: RING_PAYTABLE.crown[3],
      payout: RING_PAYTABLE.crown[3] * 20,
    });
  });

  it('ignores the order of symbols within a ring', () => {
    const orders: SymbolId[][] = [
      ['crown', 'iris', 'crown', 'flare', 'crown'],
      ['flare', 'crown', 'crown', 'crown', 'iris'],
      ['iris', 'flare', 'crown', 'crown', 'crown'],
    ];
    for (const symbols of orders) {
      expect(evaluateRing(symbols, 20)).toMatchObject({ symbol: 'crown', count: 3, payout: RING_PAYTABLE.crown[3] * 20 });
    }
  });

  it('lets wilds substitute and reports them as part of the group', () => {
    expect(evaluateRing(['wild', 'lattice', 'iris', 'lattice', 'flare'], 10)).toMatchObject({
      symbol: 'lattice',
      count: 3,
      indices: [0, 1, 3],
      payout: RING_PAYTABLE.lattice[3] * 10,
    });
  });

  it('pays only the highest eligible group in a ring', () => {
    // Crown + wild and Iris + wild are both three-of-a-kind; only Crown is paid.
    expect(evaluateRing(['crown', 'crown', 'wild', 'iris', 'iris'], 20)).toMatchObject({
      symbol: 'crown',
      count: 3,
      payout: RING_PAYTABLE.crown[3] * 20,
    });
  });

  it('pays a ring of wilds as five of the highest symbol', () => {
    expect(evaluateRing(['wild', 'wild', 'wild', 'wild', 'wild'], 10)).toMatchObject({
      symbol: 'filament',
      count: 5,
      payout: RING_PAYTABLE.filament[5] * 10,
    });
  });

  it('pays nothing without three of the same symbol', () => {
    expect(evaluateRing(['filament', 'crown', 'lattice', 'iris', 'flare'], 10)).toBeNull();
    expect(evaluateRing(['crown', 'crown', 'iris', 'iris', 'flare'], 10)).toBeNull();
  });

  it('produces whole-credit payouts at every bet', () => {
    for (const bet of [10, 20, 50, 100]) {
      for (const symbol of ['filament', 'crown', 'lattice', 'iris', 'flare'] as const) {
        for (const count of [3, 4, 5] as const) {
          const exact = RING_PAYTABLE[symbol][count] * bet;
          expect(Math.abs(exact - Math.round(exact))).toBeLessThan(1e-9);
        }
      }
    }
  });
});

describe('Ego Dissolution clusters', () => {
  it('pays five symbols connected horizontally and vertically as one cluster', () => {
    // An L shape: down reel 0, then along row 4.
    const grid = checkerField('filament', [
      [0, 2],
      [0, 3],
      [0, 4],
      [1, 4],
      [2, 4],
    ]);
    const { clusters, payout } = evaluateClusters(grid, 10);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]).toMatchObject({ symbol: 'filament', size: 5, multiplier: CLUSTER_PAYTABLE.filament[0] });
    expect(payout).toBe(Math.round(CLUSTER_PAYTABLE.filament[0] * 10));
  });

  it('does not connect symbols diagonally', () => {
    const grid = checkerField('crown', [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
    ]);
    expect(findClusters(grid)).toEqual([]);
    expect(evaluateClusters(grid, 10).payout).toBe(0);
  });

  it('needs at least five connected symbols', () => {
    const grid = checkerField('lattice', [
      [1, 1],
      [1, 2],
      [2, 1],
      [2, 2],
    ]);
    expect(findClusters(grid)).toEqual([]);
  });

  it('pays separate clusters of the same symbol separately, once each', () => {
    const grid = field([
      'C C C R I',
      'C C R I R',
      'R I R I R',
      'I R C C C',
      'R I R C C',
    ]);
    const { clusters, payout } = evaluateClusters(grid, 20);
    expect(clusters).toHaveLength(2);
    expect(clusters.every((cluster) => cluster.symbol === 'crown' && cluster.size === 5)).toBe(true);
    const cells = clusters.flatMap((cluster) => cluster.positions.map(({ reel, row }) => `${reel},${row}`));
    expect(new Set(cells).size).toBe(10);
    expect(payout).toBe(2 * Math.round(CLUSTER_PAYTABLE.crown[0] * 20));
  });

  it('uses the largest size step a cluster reaches', () => {
    expect(clusterMultiplier('iris', 4)).toBe(0);
    expect(clusterMultiplier('iris', 5)).toBe(CLUSTER_PAYTABLE.iris[0]);
    expect(clusterMultiplier('iris', 9)).toBe(CLUSTER_PAYTABLE.iris[3]); // 8+ column
    expect(clusterMultiplier('iris', 25)).toBe(CLUSTER_PAYTABLE.iris[6]); // 15+ column

    const whole = field(['R R R R R', 'R R R R R', 'R R R R R', 'R R R R R', 'R R R R R']);
    expect(evaluateClusters(whole, 10).clusters).toEqual([
      expect.objectContaining({ symbol: 'flare', size: 25, multiplier: CLUSTER_PAYTABLE.flare[6] }),
    ]);
  });

  it('never pays clusters of Quarks or Neutrinos, which have no cluster pays', () => {
    expect(clusterMultiplier('quark', 12)).toBe(0);
    const particles = field(['Q Q Q Q Q', 'Q Q Q Q Q', 'N N N N N', 'N N N N N', 'R I R I R']);
    expect(findClusters(particles)).toHaveLength(2);
    expect(evaluateClusters(particles, 10)).toEqual({ clusters: [], payout: 0 });
  });

  it('produces whole-credit payouts at every bet', () => {
    for (const bet of [10, 20, 50, 100]) {
      for (const pays of Object.values(CLUSTER_PAYTABLE)) {
        for (const multiplier of pays) {
          const exact = multiplier * bet;
          expect(Math.abs(exact - Math.round(exact))).toBeLessThan(1e-9);
        }
      }
    }
  });
});
