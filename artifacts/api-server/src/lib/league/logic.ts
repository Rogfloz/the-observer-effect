import type { RoundResult } from "@workspace/game-engine";

/**
 * Pure friends-league rules (no database, no network) so they can be unit
 * tested on their own.
 */

export const DISPLAY_NAME_MAX = 24;
/** Rounds kept per player (newest first). */
export const ROUND_HISTORY_LIMIT = 50;

/** Trims, collapses whitespace, drops control characters and caps the length. */
export function cleanDisplayName(raw: string): string {
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, DISPLAY_NAME_MAX)
    .trim();
}

export interface ProfileNames {
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
}

/**
 * A friendly default name from the sign-in profile: "Ali S." from first and
 * last name, otherwise the username. Returns null when the profile has neither
 * (the email address is never used, so it is not exposed to other players).
 */
export function deriveDisplayName(profile: ProfileNames): string | null {
  const first = cleanDisplayName(profile.firstName ?? "");
  const last = cleanDisplayName(profile.lastName ?? "");
  if (first) {
    const name = cleanDisplayName(last ? `${first} ${last[0]!.toUpperCase()}.` : first);
    if (name) return name;
  }
  const username = cleanDisplayName(profile.username ?? "");
  return username || null;
}

/** "Ali S." + 2 → "Ali S. 2", keeping the result within DISPLAY_NAME_MAX. */
export function withNumberSuffix(base: string, n: number): string {
  const suffix = ` ${n}`;
  return `${base.slice(0, DISPLAY_NAME_MAX - suffix.length).trim()}${suffix}`;
}

export interface SeatTotals {
  balance: number;
  spins: number;
  wagered: number;
  returned: number;
  winningRounds: number;
  biggestWin: number;
  bonuses: number;
  featureCounts: Record<string, number>;
}

/**
 * Applies one round to a seat: the bet is debited and the full payout
 * credited. Matches the solo game's statistics (a "winning round" is any round
 * that paid something).
 */
export function applyRound(seat: SeatTotals, round: RoundResult): SeatTotals {
  if (seat.balance < round.totalBet) throw new Error("Not enough credits for this bet.");
  return {
    balance: seat.balance - round.totalBet + round.totalPayout,
    spins: seat.spins + 1,
    wagered: seat.wagered + round.totalBet,
    returned: seat.returned + round.totalPayout,
    winningRounds: seat.winningRounds + (round.totalPayout > 0 ? 1 : 0),
    biggestWin: Math.max(seat.biggestWin, round.totalPayout),
    bonuses: seat.bonuses + (round.feature ? 1 : 0),
    featureCounts: round.feature
      ? { ...seat.featureCounts, [round.feature]: (seat.featureCounts[round.feature] ?? 0) + 1 }
      : seat.featureCounts,
  };
}

export interface StandingRow {
  playerId: number;
  balance: number;
  spins: number;
  biggestWin: number;
}

/**
 * Orders the season standings: players who have spun come first, by balance,
 * then biggest win; players who have not spun yet are listed last without a
 * rank. Equal balances share a rank (1, 2, 2, 4).
 */
export function rankStandings<T extends StandingRow>(rows: readonly T[]): Array<T & { rank: number | null }> {
  const sorted = [...rows].sort((a, b) => {
    const playedA = a.spins > 0 ? 1 : 0;
    const playedB = b.spins > 0 ? 1 : 0;
    return playedB - playedA || b.balance - a.balance || b.biggestWin - a.biggestWin || a.playerId - b.playerId;
  });
  const played = sorted.filter((row) => row.spins > 0);
  return sorted.map((row) => ({
    ...row,
    rank: row.spins > 0 ? 1 + played.filter((other) => other.balance > row.balance).length : null,
  }));
}
