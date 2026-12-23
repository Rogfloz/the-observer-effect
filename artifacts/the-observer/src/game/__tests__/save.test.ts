import { describe, expect, it } from 'vitest';
import { FEATURE_ORDER, createSeededRng, generateRound, type RoundResult } from '@workspace/game-engine';
import { createDefaultSave, parseSave, serializeSave } from '../save';

const NOW = 1_760_000_000_000;

function saveWithPending(result: RoundResult): string {
  return serializeSave({ ...createDefaultSave(NOW), pendingRound: { result, stage: 'baseSettled' } });
}

describe('saved rounds', () => {
  it.each(FEATURE_ORDER)('restores an unfinished %s round exactly', (feature) => {
    const result = generateRound({ rng: createSeededRng(`save-${feature}`), totalBet: 20, reality: 'mind', now: NOW, forceFeature: feature });
    const loaded = parseSave(saveWithPending(result), NOW);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.save.pendingRound).toEqual({ result, stage: 'baseSettled' });
  });

  it('rejects a Higgs Boson round with an unknown mass or a payout that does not match it', () => {
    const make = () => {
      const result = generateRound({ rng: createSeededRng('tampered'), totalBet: 10, reality: 'cosmos', now: NOW, forceFeature: 'higgsBoson' });
      if (result.bonus?.feature !== 'higgsBoson') throw new Error('Expected a Higgs Boson bonus');
      return { result, collision: result.bonus.collisions[0] };
    };
    const unknownMass = make();
    unknownMass.collision.mass = 7;
    const wrongPayout = make();
    wrongPayout.collision.payout += 1;
    for (const { result } of [unknownMass, wrongPayout]) {
      const loaded = parseSave(saveWithPending(result), NOW);
      expect(loaded.save.pendingRound).toBeNull();
      expect(loaded.warnings).toEqual(['An unfinished round could not be restored and was discarded.']);
    }
  });

  it('keeps statistics saved before the Higgs Boson Bonus existed', () => {
    const save = createDefaultSave(NOW);
    save.stats.spins = 12;
    const olderCounts: Record<string, number> = { ...save.stats.featureCounts };
    delete olderCounts.higgsBoson;
    const loaded = parseSave(JSON.stringify({ ...save, stats: { ...save.stats, featureCounts: olderCounts } }), NOW);
    expect(loaded.warnings).toEqual([]);
    expect(loaded.save.stats.spins).toBe(12);
    expect(loaded.save.stats.featureCounts.higgsBoson).toBe(0);
  });
});
