import { describe, expect, it } from 'vitest';
import {
  BETS,
  CLUSTER_MIN_SIZE,
  EGO_DISSOLUTION_ROUNDS,
  FEATURE_ORDER,
  GRAVITY_WELL_ROUNDS,
  HIGGS_COLLISIONS,
  HIGGS_MASS_MULTIPLIERS,
  MIRROR_REALITIES,
  OBSERVER_EFFECT_SUPERPOSED_COUNTS,
  PARTICLE_SYMBOLS,
  PERSPECTIVE_REALITIES,
  REALITY_SYMBOLS,
  RING_COUNT,
  RING_SIZE,
  SCATTER_TRIGGER_COUNT,
} from '../config';
import { evaluateBoard, evaluateClusters, evaluateRing, findScatters } from '../evaluate';
import { generateRound } from '../generate';
import { createCryptoRng, createSeededRng, pickDistinct, randomInt, weightedPick } from '../rng';
import type { BoardResult, FeatureId, Grid, RoundResult } from '../types';
import { countSymbol } from './helpers';

function expectEvaluated(boardResult: BoardResult, lineBet: number) {
  expect(boardResult).toEqual(expect.objectContaining(evaluateBoard(boardResult.grid, lineBet, boardResult.reality)));
}

function expectShape(grid: Grid) {
  expect(grid).toHaveLength(5);
  for (const column of grid) expect(column).toHaveLength(3);
}

/** Checks every invariant of a generated round, including its bonus. */
function checkRound(round: RoundResult) {
  expectShape(round.base.grid);
  expect(round.lineBet).toBe(round.totalBet / 10);
  expectEvaluated(round.base, round.lineBet);
  expect(round.base.scatterPositions).toEqual(findScatters(round.base.grid));
  expect(round.base.triggered).toBe(round.base.scatterPositions.length >= SCATTER_TRIGGER_COUNT);
  expect(round.feature !== null).toBe(round.base.triggered);
  expect(round.bonus?.feature ?? null).toBe(round.feature);
  expect(round.basePayout).toBe(round.base.payout);
  expect(round.bonusPayout).toBe(round.bonus?.payout ?? 0);
  expect(round.totalPayout).toBe(round.basePayout + round.bonusPayout);
  for (const value of [round.basePayout, round.bonusPayout, round.totalPayout]) {
    expect(Number.isInteger(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(0);
  }

  const bonus = round.bonus;
  if (!bonus) return;
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

  switch (bonus.feature) {
    case 'perspective':
      expect(bonus.boards.map((b) => b.reality)).toEqual([...PERSPECTIVE_REALITIES]);
      for (const b of bonus.boards) {
        expectShape(b.grid);
        expect(countSymbol(b.grid, 'observer')).toBe(0);
        expectEvaluated(b, round.lineBet);
      }
      expect(bonus.payout).toBe(sum(bonus.boards.map((b) => b.payout)));
      break;
    case 'observerEffect': {
      const allowed = OBSERVER_EFFECT_SUPERPOSED_COUNTS.map(([count]) => count);
      expect(allowed).toContain(bonus.superposed.length);
      expect(new Set(bonus.superposed.map(({ reel, row }) => `${reel},${row}`)).size).toBe(bonus.superposed.length);
      expect(countSymbol(bonus.board.grid, 'observer')).toBe(0);
      expectEvaluated(bonus.board, round.lineBet);
      expect(bonus.payout).toBe(bonus.board.payout);
      break;
    }
    case 'entangled': {
      const { source, target, initialGrid, board } = bonus;
      expect(source.reel).toBeLessThan(target.reel);
      expect(board.grid[source.reel][source.row]).toBe('wild');
      expect(board.grid[target.reel][target.row]).toBe('wild');
      initialGrid.forEach((column, reel) =>
        column.forEach((symbol, row) => {
          const linked = (reel === source.reel && row === source.row) || (reel === target.reel && row === target.row);
          if (!linked) expect(board.grid[reel][row]).toBe(symbol);
        }),
      );
      expect(countSymbol(initialGrid, 'observer')).toBe(0);
      expectEvaluated(board, round.lineBet);
      expect(bonus.payout).toBe(board.payout);
      break;
    }
    case 'gravityWell':
      expect(bonus.rounds).toHaveLength(GRAVITY_WELL_ROUNDS);
      for (const gravityRound of bonus.rounds) {
        expect(gravityRound.rings).toHaveLength(RING_COUNT);
        for (const ring of gravityRound.rings) {
          expect(ring.symbols).toHaveLength(RING_SIZE);
          expect(ring.symbols).not.toContain('observer');
          for (const particle of PARTICLE_SYMBOLS) expect(ring.symbols).not.toContain(particle);
          expect(ring.win).toEqual(evaluateRing(ring.symbols, round.totalBet));
        }
        expect(gravityRound.payout).toBe(sum(gravityRound.rings.map((ring) => ring.win?.payout ?? 0)));
      }
      expect(bonus.payout).toBe(sum(bonus.rounds.map((r) => r.payout)));
      break;
    case 'egoDissolution':
      expect(bonus.rounds).toHaveLength(EGO_DISSOLUTION_ROUNDS);
      for (const clusterRound of bonus.rounds) {
        expect(clusterRound.field).toHaveLength(5);
        for (const column of clusterRound.field) {
          expect(column).toHaveLength(5);
          for (const symbol of column) expect(REALITY_SYMBOLS).toContain(symbol);
        }
        expect(clusterRound).toEqual({ field: clusterRound.field, ...evaluateClusters(clusterRound.field, round.totalBet) });
        for (const cluster of clusterRound.clusters) expect(cluster.size).toBeGreaterThanOrEqual(CLUSTER_MIN_SIZE);
      }
      expect(bonus.payout).toBe(sum(bonus.rounds.map((r) => r.payout)));
      break;
    case 'cosmicMirror':
      expect(bonus.boards.map((b) => b.reality)).toEqual([...MIRROR_REALITIES]);
      for (const b of bonus.boards) {
        expect(countSymbol(b.grid, 'wild')).toBe(1);
        expect(b.grid[b.wildPosition.reel][b.wildPosition.row]).toBe('wild');
        expect(countSymbol(b.grid, 'observer')).toBe(0);
        expectEvaluated(b, round.lineBet);
      }
      expect(bonus.payout).toBe(sum(bonus.boards.map((b) => b.payout)));
      break;
    case 'higgsBoson': {
      const masses = HIGGS_MASS_MULTIPLIERS.map(([mass]) => mass);
      expect(bonus.collisions).toHaveLength(HIGGS_COLLISIONS);
      for (const collision of bonus.collisions) {
        expect(masses).toContain(collision.mass);
        expectShape(collision.board.grid);
        expect(collision.board.reality).toBe(round.reality);
        expect(countSymbol(collision.board.grid, 'observer')).toBe(0);
        expectEvaluated(collision.board, round.lineBet);
        expect(collision.payout).toBe(collision.board.payout * collision.mass);
      }
      expect(bonus.payout).toBe(sum(bonus.collisions.map((collision) => collision.payout)));
      break;
    }
  }
}

describe('random number generation', () => {
  it('replays the same sequence for the same seed', () => {
    const a = createSeededRng('observer');
    const b = createSeededRng('observer');
    const c = createSeededRng('other');
    const seqA = Array.from({ length: 50 }, () => a.nextUint32());
    expect(Array.from({ length: 50 }, () => b.nextUint32())).toEqual(seqA);
    expect(Array.from({ length: 50 }, () => c.nextUint32())).not.toEqual(seqA);
  });

  it('draws uniform integers inside the requested range', () => {
    const rng = createSeededRng(1);
    const counts = new Array(6).fill(0);
    for (let i = 0; i < 60_000; i++) counts[randomInt(rng, 6)]++;
    for (const value of counts) expect(Math.abs(value - 10_000)).toBeLessThan(500);
    expect(() => randomInt(rng, 0)).toThrow(RangeError);
  });

  it('picks by integer weight', () => {
    const rng = createSeededRng(2);
    let heavy = 0;
    for (let i = 0; i < 40_000; i++) if (weightedPick(rng, [['light', 1], ['heavy', 3]] as const) === 'heavy') heavy++;
    expect(heavy / 40_000).toBeGreaterThan(0.74);
    expect(heavy / 40_000).toBeLessThan(0.76);
    expect(() => weightedPick(rng, [['x', 0.5]] as const)).toThrow(RangeError);
  });

  it('picks distinct items', () => {
    const rng = createSeededRng(3);
    for (let i = 0; i < 200; i++) {
      const picked = pickDistinct(rng, [0, 1, 2, 3, 4, 5, 6, 7], 5);
      expect(new Set(picked).size).toBe(5);
    }
    expect(() => pickDistinct(rng, [1, 2], 3)).toThrow(RangeError);
  });

  it('uses crypto.getRandomValues for normal play', () => {
    const rng = createCryptoRng();
    const values = Array.from({ length: 200 }, () => rng.nextUint32());
    expect(values.every((value) => Number.isInteger(value) && value >= 0 && value < 2 ** 32)).toBe(true);
    expect(new Set(values).size).toBeGreaterThan(190);
  });
});

describe('round generation', () => {
  it('is fully determined by the random number generator', () => {
    const make = () => generateRound({ rng: createSeededRng('replay'), totalBet: 50, reality: 'earth', now: 1 });
    expect(make()).toEqual(make());
  });

  it('rejects unsupported bets', () => {
    expect(() => generateRound({ rng: createSeededRng(1), totalBet: 15, reality: 'mind' })).toThrow(RangeError);
  });

  it('keeps every invariant across many seeded rounds, and can reach every feature', { timeout: 60_000 }, () => {
    const rng = createSeededRng('invariants');
    const seen = Object.fromEntries(FEATURE_ORDER.map((feature) => [feature, 0])) as Record<FeatureId, number>;
    let triggers = 0;
    const rounds = 40_000;
    for (let i = 0; i < rounds; i++) {
      const round = generateRound({ rng, totalBet: BETS[i % BETS.length], reality: 'cosmos', now: 0 });
      // Full checks on a sample of ordinary rounds and on every bonus round.
      if (i < 2_000 || round.feature) checkRound(round);
      else if (round.totalPayout !== round.basePayout || round.base.triggered) throw new Error(`Inconsistent round ${i}`);
      if (round.feature) {
        triggers++;
        seen[round.feature]++;
      }
    }
    for (const feature of FEATURE_ORDER) expect(seen[feature]).toBeGreaterThan(0);
    // About 1 in 61 spins triggers a bonus; allow wide sampling noise.
    expect(triggers / rounds).toBeGreaterThan(1 / 80);
    expect(triggers / rounds).toBeLessThan(1 / 48);
  });

  it('puts Quarks and Neutrinos on base boards and Higgs Boson boards, and measures every mass', () => {
    const rng = createSeededRng('particles');
    const seenMasses = new Set<number>();
    let baseParticles = 0;
    let higgsParticles = 0;
    for (let i = 0; i < 400; i++) {
      const round = generateRound({ rng, totalBet: 10, reality: 'earth', now: 0, forceFeature: 'higgsBoson' });
      for (const particle of PARTICLE_SYMBOLS) baseParticles += countSymbol(round.base.grid, particle);
      if (round.bonus?.feature !== 'higgsBoson') throw new Error('Expected a Higgs Boson bonus');
      for (const collision of round.bonus.collisions) {
        seenMasses.add(collision.mass);
        for (const particle of PARTICLE_SYMBOLS) higgsParticles += countSymbol(collision.board.grid, particle);
      }
    }
    expect([...seenMasses].sort((a, b) => a - b)).toEqual(HIGGS_MASS_MULTIPLIERS.map(([mass]) => mass));
    // Particles are about 14% of base cells and about 38% of Higgs Boson cells.
    expect(baseParticles / (400 * 15)).toBeGreaterThan(0.1);
    expect(higgsParticles / (400 * 3 * 15)).toBeGreaterThan(0.3);
  });

  it.each(FEATURE_ORDER)('builds a complete, consistent %s bonus before anything is shown', (feature) => {
    const rng = createSeededRng(`forced-${feature}`);
    for (let i = 0; i < 150; i++) {
      const round = generateRound({ rng, totalBet: BETS[i % BETS.length], reality: 'mind', now: 0, forceFeature: feature });
      expect(round.feature).toBe(feature);
      expect(round.base.scatterPositions.length).toBeGreaterThanOrEqual(SCATTER_TRIGGER_COUNT);
      checkRound(round);
    }
  });
});
