import { describe, expect, it, vi } from 'vitest';
import { FEATURE_ORDER, createSeededRng, generateRound, getPayoutPreset, type RoundResult } from '@workspace/game-engine';
import { GameController, MemoryStorage } from '../controller';
import { GameHub } from '../hub';
import { LeagueApiError, LeagueController, seasonMessage, type LeagueApi, type LeagueSnapshot, type LeagueSpinResponse } from '../league';
import { createDefaultSettings } from '../save';
import type { Settings } from '../types';

const NOW = 1_760_000_000_000;

function roundFor(seed: string, totalBet = 10): RoundResult {
  return generateRound({ rng: createSeededRng(seed), totalBet, reality: 'cosmos', now: NOW });
}

function findRound(predicate: (round: RoundResult) => boolean, totalBet = 10): RoundResult {
  for (let i = 0; i < 100_000; i++) {
    const round = roundFor(`league-${i}`, totalBet);
    if (predicate(round)) return round;
  }
  throw new Error('No round found');
}

const PLAIN = findRound((r) => r.bonus === null && r.basePayout > 0);
const BONUS = findRound((r) => r.bonus !== null && r.basePayout > 0 && r.bonusPayout > 0);
const LOSS = findRound((r) => r.totalPayout === 0);

/** What the round looks like after travelling through JSON. */
const wire = (round: RoundResult): unknown => JSON.parse(JSON.stringify(round));

function snapshot(partial: Partial<LeagueSnapshot> = {}): LeagueSnapshot {
  return {
    seasonNumber: 1,
    presetId: 'balanced',
    balance: 10_000,
    stats: {
      spins: 0,
      wagered: 0,
      returned: 0,
      winningRounds: 0,
      biggestWin: 0,
      bonuses: 0,
      featureCounts: {},
      joinedAt: new Date(NOW - 60_000).toISOString(),
    },
    history: [],
    pendingRound: null,
    ...partial,
  };
}

function spunSnapshot(spins: number, balance: number, partial: Partial<LeagueSnapshot> = {}): LeagueSnapshot {
  const base = snapshot(partial);
  return { ...base, balance, stats: { ...base.stats, spins, wagered: spins * 10 } };
}

interface PendingCall {
  input: { totalBet: number; reality: string };
  resolve: (response: LeagueSpinResponse) => void;
  reject: (error: unknown) => void;
}

/** Spins wait until the test answers them. */
function fakeApi() {
  const calls: PendingCall[] = [];
  const presented: string[] = [];
  const api: LeagueApi = {
    spin: (input) => new Promise((resolve, reject) => calls.push({ input, resolve, reject })),
    markPresented: async (roundId) => {
      presented.push(roundId);
    },
  };
  return { api, calls, presented };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function respond(round: RoundResult, balanceBefore: number, league = { seasonNumber: 1, presetId: 'balanced' }): LeagueSpinResponse {
  return { round: wire(round), balanceAfter: balanceBefore - round.totalBet + round.totalPayout, league };
}

function makeLeague(snap: LeagueSnapshot = snapshot()) {
  const fake = fakeApi();
  const refresh = vi.fn();
  const finished = vi.fn();
  const settings: Settings = { ...createDefaultSettings(), totalBet: 10, reality: 'cosmos' };
  const league = new LeagueController({
    api: fake.api,
    snapshot: snap,
    getSettings: () => settings,
    requestRefresh: refresh,
    onRoundFinished: finished,
    previewRng: createSeededRng('preview'),
    now: () => NOW,
  });
  return { league, settings, refresh, finished, ...fake };
}

/** Starts a spin and answers it with `round`. */
async function playTo(ctx: ReturnType<typeof makeLeague>, round: RoundResult, league?: { seasonNumber: number; presetId: string }) {
  const before = ctx.league.getState().balance;
  expect(ctx.league.spin()).toBe(true);
  ctx.calls[ctx.calls.length - 1].resolve(respond(round, before, league));
  await flush();
  return before - round.totalBet + round.totalPayout;
}

describe('league controller', () => {
  it('waits for the server before starting the reels', async () => {
    const ctx = makeLeague();
    expect(ctx.league.spin()).toBe(true);
    let state = ctx.league.getState();
    expect(state.spinPending).toBe(true);
    expect(state.phase).toBe('idle');
    expect(state.balance).toBe(10_000);
    expect(ctx.league.spin()).toBe(false);
    expect(ctx.calls).toHaveLength(1);
    expect(ctx.calls[0].input).toEqual({ totalBet: 10, reality: 'cosmos' });

    ctx.calls[0].resolve(respond(PLAIN, 10_000));
    await flush();
    state = ctx.league.getState();
    expect(state.spinPending).toBe(false);
    expect(state.phase).toBe('spinning');
    expect(state.round?.id).toBe(PLAIN.id);
    // The bet is shown as taken; payouts are revealed as the round plays.
    expect(state.balance).toBe(10_000 - PLAIN.totalBet);
  });

  it('reveals base and bonus payouts, then adopts the server balance', async () => {
    const ctx = makeLeague();
    const after = await playTo(ctx, BONUS);
    ctx.league.reelsStopped();
    expect(ctx.league.getState().balance).toBe(10_000 - 10 + BONUS.basePayout);
    ctx.league.beginBonus();
    expect(ctx.league.getState().phase).toBe('bonus');
    ctx.league.completeBonus();
    expect(ctx.league.getState().balance).toBe(10_000 - 10 + BONUS.basePayout + BONUS.bonusPayout);
    ctx.league.finishRound();
    await flush();

    const state = ctx.league.getState();
    expect(state.phase).toBe('idle');
    expect(state.balance).toBe(after);
    expect(state.history[0]).toMatchObject({ id: BONUS.id, balanceAfter: after, totalPayout: BONUS.totalPayout, recovered: false });
    expect(state.stats.spins).toBe(1);
    expect(state.stats.bonuses).toBe(1);
    expect(state.lastRound?.id).toBe(BONUS.id);
    expect(ctx.presented).toEqual([BONUS.id]);
    expect(ctx.finished).toHaveBeenCalledTimes(1);
  });

  it('settles at the server balance when the presentation is skipped', async () => {
    const ctx = makeLeague();
    const after = await playTo(ctx, PLAIN);
    ctx.league.finishRound(); // ignored while the reels are still spinning
    expect(ctx.league.getState().phase).toBe('spinning');
    ctx.league.reelsStopped();
    ctx.league.finishRound();
    expect(ctx.league.getState().balance).toBe(after);
  });

  it('refuses a spin the balance cannot cover', () => {
    const ctx = makeLeague(spunSnapshot(3, 5));
    expect(ctx.league.spin()).toBe(false);
    expect(ctx.calls).toHaveLength(0);
  });

  it('keeps the balance and asks for a refresh after a network error', async () => {
    const ctx = makeLeague();
    ctx.league.spin();
    ctx.calls[0].reject(new LeagueApiError('offline', null));
    await flush();
    const state = ctx.league.getState();
    expect(state.spinPending).toBe(false);
    expect(state.phase).toBe('idle');
    expect(state.balance).toBe(10_000);
    expect(state.warning).toMatch(/If the spin went through, it will appear/);
    expect(ctx.refresh).toHaveBeenCalledTimes(1);
  });

  it('explains a rejected bet and refreshes silently when access changed', async () => {
    const ctx = makeLeague();
    ctx.league.spin();
    ctx.calls[0].reject(new LeagueApiError('short', 409));
    await flush();
    expect(ctx.league.getState().warning).toMatch(/Not enough credits/);

    ctx.league.dismissWarning();
    ctx.league.spin();
    ctx.calls[1].reject(new LeagueApiError('removed', 403));
    await flush();
    expect(ctx.league.getState().warning).toBeNull();
    expect(ctx.refresh).toHaveBeenCalledTimes(2);
  });

  it('does not show a round it cannot read', async () => {
    const ctx = makeLeague();
    ctx.league.spin();
    ctx.calls[0].resolve({ round: { id: 'broken' }, balanceAfter: 9_990, league: { seasonNumber: 1, presetId: 'balanced' } });
    await flush();
    const state = ctx.league.getState();
    expect(state.phase).toBe('idle');
    expect(state.round).toBeNull();
    expect(state.warning).toMatch(/could not display/);
    expect(ctx.refresh).toHaveBeenCalledTimes(1);
  });

  it('holds snapshots during a round and applies them when it ends', async () => {
    const ctx = makeLeague();
    await playTo(ctx, LOSS);
    ctx.league.applySnapshot(spunSnapshot(1, 9_000));
    expect(ctx.league.getState().balance).toBe(10_000 - 10);
    ctx.league.reelsStopped();
    ctx.league.finishRound();
    expect(ctx.league.getState().balance).toBe(9_000);
  });

  it('ignores a snapshot fetched before the latest spin', async () => {
    const ctx = makeLeague();
    const after = await playTo(ctx, PLAIN);
    ctx.league.reelsStopped();
    ctx.league.finishRound();
    ctx.league.applySnapshot(snapshot());
    expect(ctx.league.getState().balance).toBe(after);
    expect(ctx.league.getState().stats.spins).toBe(1);
  });

  it('starts fresh figures and explains why when a new season begins', async () => {
    const ctx = makeLeague();
    await playTo(ctx, PLAIN);
    ctx.league.reelsStopped();
    ctx.league.finishRound();
    ctx.league.applySnapshot(snapshot({ seasonNumber: 2 }));
    const state = ctx.league.getState();
    expect(state.balance).toBe(10_000);
    expect(state.stats.spins).toBe(0);
    expect(state.history).toEqual([]);
    expect(state.lastRound).toBeNull();
    expect(state.warning).toBe(seasonMessage(2));
  });

  it('counts a spin that landed in a new season towards that season', async () => {
    const ctx = makeLeague(spunSnapshot(4, 9_960));
    await playTo(ctx, PLAIN, { seasonNumber: 2, presetId: 'balanced' });
    ctx.league.reelsStopped();
    ctx.league.finishRound();
    const state = ctx.league.getState();
    expect(state.stats.spins).toBe(1);
    expect(state.history.map((h) => h.id)).toEqual([PLAIN.id]);
    expect(state.warning).toBe(seasonMessage(2));
    expect(ctx.refresh).toHaveBeenCalledTimes(1);
    // A later snapshot of the same new season with that one spin is accepted.
    ctx.league.applySnapshot(spunSnapshot(1, 12_345, { seasonNumber: 2 }));
    expect(ctx.league.getState().balance).toBe(12_345);
  });

  it('explains a round from an earlier visit exactly once', () => {
    const ctx = makeLeague(spunSnapshot(1, 9_990, { pendingRound: wire(PLAIN) }));
    const state = ctx.league.getState();
    expect(state.recovery).toMatchObject({ source: 'league', roundId: PLAIN.id, totalPayout: PLAIN.totalPayout });
    expect(state.balance).toBe(9_990);
    expect(ctx.presented).toEqual([PLAIN.id]);

    ctx.league.dismissRecovery();
    ctx.league.applySnapshot(spunSnapshot(1, 9_990, { pendingRound: wire(PLAIN) }));
    expect(ctx.league.getState().recovery).toBeNull();
    expect(ctx.presented).toEqual([PLAIN.id]);
  });

  it('never announces a round this page played as interrupted', async () => {
    const ctx = makeLeague();
    const after = await playTo(ctx, PLAIN);
    ctx.league.applySnapshot(spunSnapshot(1, after, { pendingRound: wire(PLAIN) }));
    ctx.league.reelsStopped();
    ctx.league.finishRound();
    expect(ctx.league.getState().recovery).toBeNull();
    ctx.league.applySnapshot(spunSnapshot(1, after, { pendingRound: wire(PLAIN) }));
    expect(ctx.league.getState().recovery).toBeNull();
  });

  it('previews features with the active payout setting without touching the league', () => {
    const ctx = makeLeague(snapshot({ presetId: 'generous' }));
    const feature = FEATURE_ORDER[0];
    ctx.league.startPreview(feature);
    const preview = ctx.league.getState().preview;
    const expected = generateRound({
      rng: createSeededRng('preview'),
      totalBet: 10,
      reality: 'cosmos',
      now: NOW,
      forceFeature: feature,
      baseWeights: getPayoutPreset('generous').baseWeights,
    });
    expect(preview?.round.base.grid).toEqual(expected.base.grid);
    expect(ctx.league.spin()).toBe(false);
    ctx.league.endPreview();
    expect(ctx.league.getState().preview).toBeNull();
    expect(ctx.league.getState().balance).toBe(10_000);
    expect(ctx.calls).toHaveLength(0);
  });

  it('ignores answers that arrive after it was disposed', async () => {
    const ctx = makeLeague();
    const listener = vi.fn();
    ctx.league.subscribe(listener);
    ctx.league.spin();
    listener.mockClear();
    ctx.league.dispose();
    ctx.calls[0].resolve(respond(PLAIN, 10_000));
    await flush();
    expect(listener).not.toHaveBeenCalled();
    expect(ctx.league.getState().phase).toBe('idle');
  });
});

describe('game hub', () => {
  function makeHub() {
    const solo = new GameController({ storage: new MemoryStorage(), rng: createSeededRng('solo'), previewRng: createSeededRng('solo:preview'), now: () => NOW });
    const fake = fakeApi();
    const created: string[] = [];
    const hub = new GameHub(solo, (key, snap) => {
      created.push(key);
      return new LeagueController({
        api: fake.api,
        snapshot: snap,
        getSettings: () => solo.getState().settings,
        requestRefresh: () => {},
        previewRng: createSeededRng('preview'),
        now: () => NOW,
      });
    });
    return { hub, solo, created, ...fake };
  }

  /** Plays the active solo round to the end. */
  function finishSoloRound(hub: GameHub) {
    hub.actions.reelsStopped();
    hub.actions.finishRound();
  }

  it('waits while connecting, then plays the league once approved', () => {
    const { hub } = makeHub();
    expect(hub.getState().mode).toBe('solo');
    hub.setMembership({ kind: 'connecting' });
    expect(hub.getState().connecting).toBe(true);
    expect(hub.actions.spin()).toBe(false);

    hub.setMembership({ kind: 'league', key: 'user-a', snapshot: spunSnapshot(2, 8_000, { presetId: 'tight' }) });
    const state = hub.getState();
    expect(state.mode).toBe('league');
    expect(state.connecting).toBe(false);
    expect(state.balance).toBe(8_000);
    expect(state.presetId).toBe('tight');
  });

  it('never switches games in the middle of a round', () => {
    const { hub } = makeHub();
    expect(hub.actions.spin()).toBe(true);
    hub.setMembership({ kind: 'league', key: 'user-a', snapshot: snapshot() });
    expect(hub.getState().mode).toBe('solo');
    expect(hub.getState().phase).toBe('spinning');
    finishSoloRound(hub);
    expect(hub.getState().mode).toBe('league');
    expect(hub.getState().balance).toBe(10_000);
  });

  it('keeps settings in the solo controller and locks the bet while a league spin is pending', () => {
    const { hub, calls } = makeHub();
    hub.setMembership({ kind: 'league', key: 'user-a', snapshot: snapshot() });
    hub.actions.setBet(20);
    expect(hub.getState().settings.totalBet).toBe(20);
    expect(hub.actions.spin()).toBe(true);
    expect(calls[0].input.totalBet).toBe(20);
    hub.actions.setBet(50);
    expect(hub.getState().settings.totalBet).toBe(20);
    hub.actions.resetCredits();
    hub.actions.clearHistory();
    expect(hub.getState().mode).toBe('league');
  });

  it('returns to solo after the round when membership ends', async () => {
    const { hub, calls } = makeHub();
    hub.setMembership({ kind: 'league', key: 'user-a', snapshot: snapshot() });
    hub.actions.spin();
    hub.setMembership({ kind: 'solo' });
    expect(hub.getState().mode).toBe('league');
    calls[0].resolve(respond(PLAIN, 10_000));
    await flush();
    expect(hub.getState().phase).toBe('spinning');
    hub.actions.reelsStopped();
    hub.actions.finishRound();
    expect(hub.getState().mode).toBe('solo');
  });

  it('updates the same account in place and starts fresh for another account', () => {
    const { hub, created } = makeHub();
    hub.setMembership({ kind: 'league', key: 'user-a', snapshot: snapshot() });
    hub.setMembership({ kind: 'league', key: 'user-a', snapshot: spunSnapshot(1, 9_500) });
    expect(created).toEqual(['user-a']);
    expect(hub.getState().balance).toBe(9_500);

    hub.setMembership({ kind: 'league', key: 'user-b', snapshot: spunSnapshot(7, 4_200) });
    expect(created).toEqual(['user-a', 'user-b']);
    expect(hub.getState().balance).toBe(4_200);
  });

  it('returns the same state object when nothing changed', () => {
    const { hub } = makeHub();
    const before = hub.getState();
    hub.setMembership({ kind: 'solo' });
    expect(hub.getState()).toBe(before);
  });
});
