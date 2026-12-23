import { describe, expect, it } from 'vitest';
import { ALL_SYMBOLS, BASE_WEIGHTS } from '../config';
import { generateRound } from '../generate';
import { combinePayoutMath, computeBaseGameMath, computeBonusMath } from '../math';
import { DEFAULT_PAYOUT_PRESET_ID, PAYOUT_PRESETS, getPayoutPreset, isPayoutPresetId } from '../presets';
import { createSeededRng } from '../rng';
import { parseRound } from '../schema';

// Seeded and smaller than the report's 400,000 fields; Ego Dissolution moves the total by far less than the tolerance.
const bonus = computeBonusMath({ egoSamples: 50_000 });

describe('payout presets', () => {
  it('offers Tight, Balanced and Generous, with Balanced as the default', () => {
    expect(PAYOUT_PRESETS.map((preset) => preset.id)).toEqual(['tight', 'balanced', 'generous']);
    expect(DEFAULT_PAYOUT_PRESET_ID).toBe('balanced');
    expect(getPayoutPreset('balanced').baseWeights).toEqual(BASE_WEIGHTS);
  });

  it('changes only the base-game wild weight', () => {
    for (const preset of PAYOUT_PRESETS) {
      for (const symbol of ALL_SYMBOLS) {
        const expected = symbol === 'wild' ? preset.wildWeight : BASE_WEIGHTS[symbol];
        expect(preset.baseWeights[symbol]).toBe(expected);
      }
    }
  });

  it('states returns and bonus chances that match the exact math', () => {
    for (const preset of PAYOUT_PRESETS) {
      const math = combinePayoutMath(computeBaseGameMath(preset.baseWeights), bonus);
      expect(Math.abs(math.totalReturn - preset.estimatedReturn)).toBeLessThan(0.002);
      expect(Math.abs(1 / math.pTrigger - 1 / preset.bonusChance)).toBeLessThan(0.06);
    }
  });

  it('orders presets from least to most generous, all below 100%', () => {
    const returns = PAYOUT_PRESETS.map((preset) => preset.estimatedReturn);
    const paying = PAYOUT_PRESETS.map((preset) => preset.payingSpinShare);
    expect([...returns].sort((a, b) => a - b)).toEqual(returns);
    expect([...paying].sort((a, b) => a - b)).toEqual(paying);
    expect(Math.max(...returns)).toBeLessThan(1);
  });

  it('validates preset ids and falls back to Balanced for unknown ones', () => {
    expect(isPayoutPresetId('generous')).toBe(true);
    expect(isPayoutPresetId('jackpot')).toBe(false);
    expect(isPayoutPresetId(3)).toBe(false);
    expect(getPayoutPreset('jackpot').id).toBe('balanced');
    expect(getPayoutPreset(null).id).toBe('balanced');
  });
});

describe('generateRound with base weights', () => {
  it('draws the base board from the supplied table', () => {
    const round = generateRound({ rng: createSeededRng('all-wild'), totalBet: 10, reality: 'cosmos', baseWeights: { wild: 1 } });
    expect(round.base.grid.flat().every((symbol) => symbol === 'wild')).toBe(true);
    expect(round.base.lineWins).toHaveLength(10);
    expect(parseRound(round)).not.toBeNull();
  });

  it('produces valid rounds for every preset', () => {
    const rng = createSeededRng('preset-rounds');
    for (const preset of PAYOUT_PRESETS) {
      for (let i = 0; i < 200; i++) {
        const round = generateRound({ rng, totalBet: 20, reality: 'earth', baseWeights: preset.baseWeights });
        expect(parseRound(round)).not.toBeNull();
      }
    }
  });
});

describe('parseRound', () => {
  it('rejects damaged rounds', () => {
    const round = generateRound({ rng: createSeededRng('damaged'), totalBet: 10, reality: 'mind' });
    expect(parseRound({ ...round, totalPayout: round.totalPayout + 1 })).toBeNull();
    expect(parseRound({ ...round, totalBet: 15 })).toBeNull();
    expect(parseRound(null)).toBeNull();
    expect(parseRound('round')).toBeNull();
  });
});
