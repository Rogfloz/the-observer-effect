import { describe, expect, it } from 'vitest';
import { FEATURE_ORDER, STARTING_BALANCE, createSeededRng, generateRound, type RoundResult } from '@workspace/game-engine';
import { GameController, MemoryStorage, type StorageLike } from '../controller';
import { createDefaultSave, parseSave, SAVE_KEY, serializeSave, type SaveData } from '../save';
import type { PendingStage } from '../types';

const NOW = 1_760_000_000_000;

function makeController(storage: StorageLike | null, seed: string) {
  return new GameController({
    storage,
    rng: createSeededRng(seed),
    previewRng: createSeededRng(`${seed}:preview`),
    now: () => NOW,
  });
}

/** The first round a controller with this seed will play (default bet 10). */
function firstRound(seed: string): RoundResult {
  return generateRound({ rng: createSeededRng(seed), totalBet: 10, reality: 'cosmos', now: NOW });
}

/** Finds a seed whose first round satisfies `predicate`. */
function findSeed(predicate: (round: RoundResult) => boolean): string {
  for (let i = 0; i < 100_000; i++) {
    const seed = `seed-${i}`;
    if (predicate(firstRound(seed))) return seed;
  }
  throw new Error('No seed found');
}

const BONUS_SEED = findSeed((r) => r.bonus !== null && r.basePayout > 0 && r.bonusPayout > 0);
const PLAIN_SEED = findSeed((r) => r.bonus === null && r.basePayout > 0);
const LOSING_SEED = findSeed((r) => r.totalPayout === 0);

function stored(storage: MemoryStorage): SaveData {
  return parseSave(storage.getItem(SAVE_KEY), NOW).save;
}

function storeSave(storage: MemoryStorage, mutate: (save: SaveData) => unknown) {
  const save = createDefaultSave(NOW);
  const result = mutate(save);
  storage.setItem(SAVE_KEY, typeof result === 'string' ? result : serializeSave(save));
}

/** Plays the current round up to the given stage. */
function advanceTo(controller: GameController, stage: PendingStage) {
  if (stage === 'spinning') return;
  controller.actions.reelsStopped();
  if (stage === 'bonusSettled') {
    controller.actions.beginBonus();
    controller.actions.completeBonus();
  }
}

describe('bets and payouts', () => {
  it('debits the bet once and credits base and bonus payouts exactly once', () => {
    const storage = new MemoryStorage();
    const game = makeController(storage, BONUS_SEED);
    const expected = firstRound(BONUS_SEED);

    expect(game.actions.spin()).toBe(true);
    const round = game.getState().round as RoundResult;
    expect(round).toEqual(expected);
    expect(game.getState().phase).toBe('spinning');
    expect(game.getState().balance).toBe(STARTING_BALANCE - 10);
    expect(stored(storage).balance).toBe(STARTING_BALANCE - 10);
    expect(stored(storage).pendingRound).toEqual({ result: expected, stage: 'spinning' });

    // Nothing else can start or change while the round is active.
    expect(game.actions.spin()).toBe(false);
    game.actions.setBet(100);
    game.actions.setReality('mind');
    game.actions.startPreview('perspective');
    game.actions.completeBonus();
    game.actions.finishRound();
    expect(game.getState().phase).toBe('spinning');
    expect(game.getState().balance).toBe(STARTING_BALANCE - 10);
    expect(game.getState().settings.totalBet).toBe(10);
    expect(game.getState().preview).toBeNull();

    game.actions.reelsStopped();
    game.actions.reelsStopped();
    expect(game.getState().phase).toBe('baseResult');
    expect(game.getState().balance).toBe(STARTING_BALANCE - 10 + round.basePayout);

    game.actions.beginBonus();
    expect(game.getState().phase).toBe('bonus');
    game.actions.completeBonus();
    game.actions.completeBonus();
    expect(game.getState().phase).toBe('settlement');
    const final = STARTING_BALANCE - 10 + round.totalPayout;
    expect(game.getState().balance).toBe(final);

    game.actions.finishRound();
    game.actions.finishRound();
    const state = game.getState();
    expect(state.phase).toBe('idle');
    expect(state.balance).toBe(final);
    expect(state.lastRound?.id).toBe(round.id);
    expect(state.lastWin).toBe(round.totalPayout);
    expect(state.history).toHaveLength(1);
    expect(state.history[0]).toMatchObject({
      id: round.id,
      totalBet: 10,
      basePayout: round.basePayout,
      bonusPayout: round.bonusPayout,
      totalPayout: round.totalPayout,
      feature: round.feature,
      balanceAfter: final,
      recovered: false,
    });
    expect(state.stats).toMatchObject({ spins: 1, wagered: 10, returned: round.totalPayout, winningRounds: 1, bonuses: 1 });
    expect(state.stats.featureCounts[round.feature!]).toBe(1);
    expect(stored(storage)).toMatchObject({ balance: final, pendingRound: null });
  });

  it('still pays an unplayed bonus exactly once if the round is finished early', () => {
    const storage = new MemoryStorage();
    const game = makeController(storage, BONUS_SEED);
    const round = firstRound(BONUS_SEED);
    game.actions.spin();
    game.actions.reelsStopped();
    game.actions.finishRound();
    expect(game.getState().balance).toBe(STARTING_BALANCE - 10 + round.totalPayout);
    expect(game.getState().history).toHaveLength(1);
  });

  it('runs a round without a bonus straight back to idle', () => {
    const game = makeController(new MemoryStorage(), PLAIN_SEED);
    const round = firstRound(PLAIN_SEED);
    game.actions.spin();
    game.actions.reelsStopped();
    game.actions.beginBonus(); // no bonus: ignored
    expect(game.getState().phase).toBe('baseResult');
    game.actions.finishRound();
    expect(game.getState().phase).toBe('idle');
    expect(game.getState().balance).toBe(STARTING_BALANCE - 10 + round.basePayout);
  });

  it('records losing rounds without crediting anything', () => {
    const game = makeController(new MemoryStorage(), LOSING_SEED);
    game.actions.spin();
    game.actions.reelsStopped();
    game.actions.finishRound();
    expect(game.getState().balance).toBe(STARTING_BALANCE - 10);
    expect(game.getState().stats).toMatchObject({ spins: 1, wagered: 10, returned: 0, winningRounds: 0 });
  });

  it('refuses to spin without enough demo credits and allows a free reset', () => {
    const storage = new MemoryStorage();
    storeSave(storage, (save) => {
      save.balance = 5;
    });
    const game = makeController(storage, PLAIN_SEED);
    expect(game.actions.spin()).toBe(false);
    expect(game.getState().balance).toBe(5);
    expect(game.getState().phase).toBe('idle');

    game.actions.resetCredits();
    expect(game.getState().balance).toBe(STARTING_BALANCE);
    expect(game.actions.spin()).toBe(true);
  });

  it('keeps history but restarts statistics on reset', () => {
    const game = makeController(new MemoryStorage(), PLAIN_SEED);
    game.actions.spin();
    game.actions.reelsStopped();
    game.actions.finishRound();
    game.actions.resetCredits();
    expect(game.getState().balance).toBe(STARTING_BALANCE);
    expect(game.getState().history).toHaveLength(1);
    expect(game.getState().stats.spins).toBe(0);
  });

  it('changes bet and reality only between rounds, and persists them', () => {
    const storage = new MemoryStorage();
    const game = makeController(storage, PLAIN_SEED);
    game.actions.setBet(50);
    game.actions.setBet(33);
    game.actions.setReality('earth');
    expect(game.getState().settings).toMatchObject({ totalBet: 50, reality: 'earth' });
    expect(stored(storage).settings).toMatchObject({ totalBet: 50, reality: 'earth' });
    game.actions.spin();
    expect(game.getState().round?.totalBet).toBe(50);
    expect(game.getState().round?.reality).toBe('earth');
    expect(game.getState().balance).toBe(STARTING_BALANCE - 50);
  });
});

describe('reload recovery', () => {
  const expectedCredit: Record<PendingStage, (round: RoundResult) => number> = {
    spinning: (round) => round.totalPayout,
    baseSettled: (round) => round.bonusPayout,
    bonusSettled: () => 0,
  };

  it.each(['spinning', 'baseSettled', 'bonusSettled'] as const)(
    'settles a round interrupted at stage "%s" exactly once',
    (stage) => {
      const storage = new MemoryStorage();
      const round = firstRound(BONUS_SEED);
      const tab = makeController(storage, BONUS_SEED);
      tab.actions.spin();
      advanceTo(tab, stage);
      const final = STARTING_BALANCE - 10 + round.totalPayout;

      // The page reloads: a new controller reads the same storage.
      const reloaded = makeController(storage, 'after-reload');
      const state = reloaded.getState();
      expect(state.phase).toBe('idle');
      expect(state.balance).toBe(final);
      expect(state.recovery).toEqual({
        source: 'browser',
        roundId: round.id,
        totalBet: 10,
        totalPayout: round.totalPayout,
        creditedNow: expectedCredit[stage](round),
        feature: round.feature,
        stage,
      });
      expect(state.lastRound?.id).toBe(round.id);
      expect(state.history).toHaveLength(1);
      expect(state.history[0]).toMatchObject({ id: round.id, recovered: true, totalPayout: round.totalPayout });
      expect(state.stats.spins).toBe(1);
      expect(stored(storage)).toMatchObject({ balance: final, pendingRound: null });

      // Reloading again changes nothing.
      const again = makeController(storage, 'second-reload');
      expect(again.getState().balance).toBe(final);
      expect(again.getState().recovery).toBeNull();
      expect(again.getState().history).toHaveLength(1);

      // The stale page cannot pay the round a second time.
      tab.actions.reelsStopped();
      tab.actions.beginBonus();
      tab.actions.completeBonus();
      tab.actions.finishRound();
      expect(tab.getState().phase).toBe('idle');
      expect(stored(storage)).toMatchObject({ balance: final, pendingRound: null });
      expect(stored(storage).history).toHaveLength(1);
    },
  );

  it('settles a round left open in another tab before starting a new one', () => {
    const storage = new MemoryStorage();
    const first = firstRound(BONUS_SEED);
    const tabA = makeController(storage, BONUS_SEED);
    const tabB = makeController(storage, PLAIN_SEED);
    const second = firstRound(PLAIN_SEED);

    tabA.actions.spin();
    expect(tabB.actions.spin()).toBe(true);
    expect(tabB.getState().recovery?.roundId).toBe(first.id);

    tabA.actions.reelsStopped(); // stale: abandoned without crediting
    expect(tabA.getState().phase).toBe('idle');

    tabB.actions.reelsStopped();
    tabB.actions.finishRound();
    const final = STARTING_BALANCE - 10 + first.totalPayout - 10 + second.totalPayout;
    expect(tabB.getState().balance).toBe(final);
    expect(stored(storage).balance).toBe(final);
    expect(stored(storage).history.map((entry) => [entry.id, entry.recovered])).toEqual([
      [second.id, false],
      [first.id, true],
    ]);
  });
});

describe('feature previews', () => {
  it.each(FEATURE_ORDER)('previews %s without touching balance, history, statistics or storage', (feature) => {
    const storage = new MemoryStorage();
    const game = makeController(storage, PLAIN_SEED);
    game.actions.spin();
    game.actions.reelsStopped();
    game.actions.finishRound();
    const before = game.getState();
    const raw = storage.getItem(SAVE_KEY);

    game.actions.startPreview(feature);
    const preview = game.getState().preview;
    expect(preview?.feature).toBe(feature);
    expect(preview?.round.bonus?.feature).toBe(feature);
    expect(game.getState().phase).toBe('idle');
    expect(game.actions.spin()).toBe(false); // no spinning while a preview is open
    game.actions.endPreview();

    const after = game.getState();
    expect(after.preview).toBeNull();
    expect(after.balance).toBe(before.balance);
    expect(after.history).toEqual(before.history);
    expect(after.stats).toEqual(before.stats);
    expect(storage.getItem(SAVE_KEY)).toBe(raw);
  });

  it('works with an empty balance', () => {
    const storage = new MemoryStorage();
    storeSave(storage, (save) => {
      save.balance = 0;
    });
    const game = makeController(storage, PLAIN_SEED);
    game.actions.startPreview('cosmicMirror');
    expect(game.getState().preview?.round.feature).toBe('cosmicMirror');
    expect(game.getState().balance).toBe(0);
  });

  it('never consumes the random numbers used for real spins', () => {
    const withPreviews = makeController(new MemoryStorage(), PLAIN_SEED);
    for (const feature of FEATURE_ORDER) {
      withPreviews.actions.startPreview(feature);
      withPreviews.actions.endPreview();
    }
    withPreviews.actions.spin();
    const without = makeController(new MemoryStorage(), PLAIN_SEED);
    without.actions.spin();
    expect(withPreviews.getState().round).toEqual(without.getState().round);
  });
});

describe('malformed or unavailable storage', () => {
  it.each([
    ['unreadable JSON', '{not json'],
    ['a non-object', '[1,2,3]'],
    ['an unknown version', JSON.stringify({ version: 99, balance: 5 })],
  ])('starts a fresh session from %s', (_label, raw) => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, raw);
    const game = makeController(storage, PLAIN_SEED);
    expect(game.getState().balance).toBe(STARTING_BALANCE);
    expect(game.getState().warning).toMatch(/fresh demo session/);
    expect(parseSave(storage.getItem(SAVE_KEY), NOW).warnings).toEqual([]); // repaired on disk
  });

  it('repairs damaged sections individually', () => {
    const storage = new MemoryStorage();
    const goodEntry = {
      id: 'abc',
      time: NOW,
      reality: 'earth',
      totalBet: 20,
      basePayout: 4,
      bonusPayout: 0,
      totalPayout: 4,
      feature: null,
      scatters: 1,
      balanceAfter: 9984,
      recovered: false,
    };
    storeSave(storage, (save) => {
      const damaged = save as unknown as Record<string, unknown>;
      damaged.balance = -50;
      damaged.settings = { ...save.settings, volume: 7, totalBet: 33, reality: 'earth' };
      damaged.history = [goodEntry, { id: 'broken' }];
      return JSON.stringify(damaged);
    });
    const state = makeController(storage, PLAIN_SEED).getState();
    expect(state.balance).toBe(STARTING_BALANCE);
    expect(state.settings).toMatchObject({ volume: 0.6, totalBet: 10, reality: 'earth' });
    expect(state.history).toEqual([goodEntry]);
    expect(state.warning).toMatch(/balance/);
  });

  it('refunds the bet of a damaged round that had not paid anything yet', () => {
    const storage = new MemoryStorage();
    const game = makeController(storage, BONUS_SEED);
    game.actions.spin();
    const save = JSON.parse(storage.getItem(SAVE_KEY)!);
    save.pendingRound.result.totalPayout += 1_000; // tampered: no longer consistent
    storage.setItem(SAVE_KEY, JSON.stringify(save));

    const state = makeController(storage, 'reload').getState();
    expect(state.balance).toBe(STARTING_BALANCE);
    expect(state.recovery).toBeNull();
    expect(state.warning).toMatch(/refunded/);
  });

  it('discards a damaged round that was already partly paid, without a refund', () => {
    const storage = new MemoryStorage();
    const round = firstRound(BONUS_SEED);
    const game = makeController(storage, BONUS_SEED);
    game.actions.spin();
    game.actions.reelsStopped();
    const save = JSON.parse(storage.getItem(SAVE_KEY)!);
    save.pendingRound.result.bonus = 'garbage';
    storage.setItem(SAVE_KEY, JSON.stringify(save));

    const state = makeController(storage, 'reload').getState();
    expect(state.balance).toBe(STARTING_BALANCE - 10 + round.basePayout);
    expect(state.warning).toMatch(/discarded/);
  });

  it('keeps playing in memory when storage is blocked', () => {
    const blocked: StorageLike = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('SecurityError');
      },
    };
    const game = makeController(blocked, PLAIN_SEED);
    expect(game.getState().warning).toBeTruthy();
    expect(game.actions.spin()).toBe(true);
    game.actions.reelsStopped();
    game.actions.finishRound();
    expect(game.getState().history).toHaveLength(1);
  });

  it('warns when saving fails but keeps the session going', () => {
    let failWrites = false;
    const memory = new MemoryStorage();
    const flaky: StorageLike = {
      getItem: (key) => memory.getItem(key),
      setItem: (key, value) => {
        if (failWrites) throw new Error('QuotaExceededError');
        memory.setItem(key, value);
      },
    };
    const game = makeController(flaky, PLAIN_SEED);
    failWrites = true;
    expect(game.actions.spin()).toBe(true);
    expect(game.getState().warning).toMatch(/could not be saved/);
    expect(game.getState().balance).toBe(STARTING_BALANCE - 10);
  });

  it('plays without persistence when no storage exists', () => {
    const game = makeController(null, PLAIN_SEED);
    expect(game.getState().storageAvailable).toBe(false);
    expect(game.getState().warning).toMatch(/unavailable/);
    expect(game.actions.spin()).toBe(true);
  });
});
