import { HISTORY_LIMIT, type RoundResult } from '@workspace/game-engine';
import type { SaveData } from './save';
import type { HistoryEntry, SessionStats } from './types';

/**
 * Pure settlement transitions on SaveData. Each function is idempotent with
 * respect to the stored stage of the pending round:
 *
 *   startRound          debit bet once, store round as 'spinning'
 *   settleBase          'spinning'     → 'baseSettled'  (+ base payout)
 *   settleBonus         'baseSettled'  → 'bonusSettled' (+ bonus payout)
 *   finishPendingRound  any stage      → cleared        (+ anything still unpaid, history, stats)
 *
 * Calling a transition twice, or for a round that is not pending, returns the
 * save unchanged — so a bet is debited exactly once and every payout is
 * credited exactly once, even across reloads.
 */

export function startRound(save: SaveData, round: RoundResult): SaveData {
  if (save.pendingRound) throw new Error('A round is already in progress.');
  if (save.balance < round.totalBet) throw new Error('Not enough demo credits for this bet.');
  return {
    ...save,
    balance: save.balance - round.totalBet,
    pendingRound: { result: round, stage: 'spinning' },
  };
}

export function settleBase(save: SaveData, roundId: string): SaveData {
  const pending = save.pendingRound;
  if (!pending || pending.result.id !== roundId || pending.stage !== 'spinning') return save;
  return {
    ...save,
    balance: save.balance + pending.result.basePayout,
    pendingRound: { ...pending, stage: 'baseSettled' },
  };
}

export function settleBonus(save: SaveData, roundId: string): SaveData {
  const afterBase = settleBase(save, roundId);
  const pending = afterBase.pendingRound;
  if (!pending || pending.result.id !== roundId || pending.stage !== 'baseSettled') return afterBase;
  return {
    ...afterBase,
    balance: afterBase.balance + pending.result.bonusPayout,
    pendingRound: { ...pending, stage: 'bonusSettled' },
  };
}

export function applyRoundToStats(stats: SessionStats, round: RoundResult): SessionStats {
  return {
    ...stats,
    spins: stats.spins + 1,
    wagered: stats.wagered + round.totalBet,
    returned: stats.returned + round.totalPayout,
    winningRounds: stats.winningRounds + (round.totalPayout > 0 ? 1 : 0),
    biggestWin: Math.max(stats.biggestWin, round.totalPayout),
    bonuses: stats.bonuses + (round.feature ? 1 : 0),
    featureCounts: round.feature
      ? { ...stats.featureCounts, [round.feature]: stats.featureCounts[round.feature] + 1 }
      : stats.featureCounts,
  };
}

export interface FinishResult {
  save: SaveData;
  /** Credits added by this call (only the parts that had not been paid yet). */
  credited: number;
  entry: HistoryEntry | null;
}

export function finishPendingRound(save: SaveData, roundId: string, now: number, recovered: boolean): FinishResult {
  const pending = save.pendingRound;
  if (!pending || pending.result.id !== roundId) return { save, credited: 0, entry: null };

  const round = pending.result;
  let credited = 0;
  if (pending.stage === 'spinning') credited = round.basePayout + round.bonusPayout;
  else if (pending.stage === 'baseSettled') credited = round.bonusPayout;

  const balance = save.balance + credited;
  const entry: HistoryEntry = {
    id: round.id,
    time: now,
    reality: round.reality,
    totalBet: round.totalBet,
    basePayout: round.basePayout,
    bonusPayout: round.bonusPayout,
    totalPayout: round.totalPayout,
    feature: round.feature,
    scatters: round.base.scatterPositions.length,
    balanceAfter: balance,
    recovered,
  };

  return {
    save: {
      ...save,
      balance,
      stats: applyRoundToStats(save.stats, round),
      history: [entry, ...save.history].slice(0, HISTORY_LIMIT),
      pendingRound: null,
    },
    credited,
    entry,
  };
}
