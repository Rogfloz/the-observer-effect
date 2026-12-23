import { describe, expect, it } from "vitest";
import { createSeededRng, generateRound, STARTING_BALANCE, type RoundResult } from "@workspace/game-engine";
import {
  DISPLAY_NAME_MAX,
  applyRound,
  cleanDisplayName,
  deriveDisplayName,
  rankStandings,
  withNumberSuffix,
  type SeatTotals,
} from "../logic";

const freshSeat = (): SeatTotals => ({
  balance: STARTING_BALANCE,
  spins: 0,
  wagered: 0,
  returned: 0,
  winningRounds: 0,
  biggestWin: 0,
  bonuses: 0,
  featureCounts: {},
});

function findRound(predicate: (round: RoundResult) => boolean, totalBet = 20): RoundResult {
  const rng = createSeededRng("league-logic");
  for (let i = 0; i < 20000; i++) {
    const round = generateRound({ rng, totalBet, reality: "cosmos", now: 0 });
    if (predicate(round)) return round;
  }
  throw new Error("No matching round found");
}

describe("display names", () => {
  it("cleans whitespace and control characters and caps the length", () => {
    expect(cleanDisplayName("  Ali \n  Sadeh\u0007 ")).toBe("Ali Sadeh");
    expect(cleanDisplayName("x".repeat(40))).toHaveLength(DISPLAY_NAME_MAX);
    expect(cleanDisplayName("   ")).toBe("");
  });

  it("derives a friendly name from the profile but never from the email", () => {
    expect(deriveDisplayName({ firstName: "Ali", lastName: "sadeh" })).toBe("Ali S.");
    expect(deriveDisplayName({ firstName: "Ali" })).toBe("Ali");
    expect(deriveDisplayName({ username: "quarkfan" })).toBe("quarkfan");
    expect(deriveDisplayName({ firstName: " ", lastName: null, username: null })).toBeNull();
  });

  it("adds number suffixes without exceeding the limit", () => {
    expect(withNumberSuffix("Ali S.", 2)).toBe("Ali S. 2");
    const long = withNumberSuffix("y".repeat(DISPLAY_NAME_MAX), 12);
    expect(long).toHaveLength(DISPLAY_NAME_MAX);
    expect(long.endsWith(" 12")).toBe(true);
  });
});

describe("applyRound", () => {
  it("debits the bet and credits the full payout exactly once", () => {
    const round = findRound((r) => r.totalPayout > 0 && r.feature !== null);
    const next = applyRound(freshSeat(), round);
    expect(next.balance).toBe(STARTING_BALANCE - round.totalBet + round.totalPayout);
    expect(next.spins).toBe(1);
    expect(next.wagered).toBe(round.totalBet);
    expect(next.returned).toBe(round.totalPayout);
    expect(next.winningRounds).toBe(1);
    expect(next.biggestWin).toBe(round.totalPayout);
    expect(next.bonuses).toBe(1);
    expect(next.featureCounts[round.feature as string]).toBe(1);
  });

  it("counts a losing round without changing win statistics", () => {
    const round = findRound((r) => r.totalPayout === 0);
    const next = applyRound({ ...freshSeat(), biggestWin: 500, winningRounds: 3 }, round);
    expect(next.balance).toBe(STARTING_BALANCE - round.totalBet);
    expect(next.winningRounds).toBe(3);
    expect(next.biggestWin).toBe(500);
    expect(next.bonuses).toBe(0);
    expect(next.featureCounts).toEqual({});
  });

  it("refuses a bet larger than the balance", () => {
    const round = findRound(() => true, 100);
    expect(() => applyRound({ ...freshSeat(), balance: 50 }, round)).toThrow();
  });
});

describe("rankStandings", () => {
  const row = (playerId: number, balance: number, spins: number, biggestWin = 0) => ({ playerId, balance, spins, biggestWin });

  it("ranks players who have spun by balance and lists the rest last", () => {
    const ranked = rankStandings([row(1, 10000, 0), row(2, 12000, 5), row(3, 9000, 8), row(4, 12000, 2, 900)]);
    expect(ranked.map((r) => r.playerId)).toEqual([4, 2, 3, 1]);
    expect(ranked.map((r) => r.rank)).toEqual([1, 1, 3, null]);
  });

  it("handles an empty league", () => {
    expect(rankStandings([])).toEqual([]);
  });
});
