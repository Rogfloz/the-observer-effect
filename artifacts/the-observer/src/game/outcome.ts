import { WIN_TIERS } from '@workspace/game-engine';

/**
 * How a payout should be presented relative to the bet that produced it.
 * A payout below the bet is a partial return, not a win, and must never be
 * celebrated as profit.
 */
export type OutcomeKind = 'none' | 'returned' | 'even' | 'win' | 'big' | 'epic';

export interface Outcome {
  kind: OutcomeKind;
  payout: number;
  bet: number;
  /** payout − bet (negative for partial returns and losses). */
  net: number;
  /** payout ÷ bet. */
  multiple: number;
  /** True only for genuine net wins (payout > bet). */
  celebrate: boolean;
}

export function classifyOutcome(payout: number, bet: number): Outcome {
  const multiple = bet > 0 ? payout / bet : 0;
  let kind: OutcomeKind;
  if (payout <= 0) kind = 'none';
  else if (payout < bet) kind = 'returned';
  else if (payout === bet) kind = 'even';
  else if (multiple >= WIN_TIERS.epic) kind = 'epic';
  else if (multiple >= WIN_TIERS.big) kind = 'big';
  else kind = 'win';
  return { kind, payout, bet, net: payout - bet, multiple, celebrate: kind === 'win' || kind === 'big' || kind === 'epic' };
}

export function formatCredits(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

/** Short, honest label for an outcome, e.g. "Returned 4 of 10" or "Win 240". */
export function outcomeLabel(outcome: Outcome): string {
  const payout = formatCredits(outcome.payout);
  switch (outcome.kind) {
    case 'none':
      return 'No win';
    case 'returned':
      return `Returned ${payout} of ${formatCredits(outcome.bet)}`;
    case 'even':
      return `Returned ${payout} (your bet back)`;
    case 'win':
      return `Win ${payout}`;
    case 'big':
      return `Big win ${payout}`;
    case 'epic':
      return `Epic win ${payout}`;
    default:
      return payout;
  }
}
