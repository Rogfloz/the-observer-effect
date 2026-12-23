import { describe, expect, it } from 'vitest';
import { WIN_TIERS } from '@workspace/game-engine';
import { classifyOutcome, outcomeLabel } from '../outcome';

describe('honest outcome labels', () => {
  it('never celebrates a payout that is not above the bet', () => {
    expect(classifyOutcome(0, 10)).toMatchObject({ kind: 'none', celebrate: false, net: -10 });
    expect(classifyOutcome(4, 10)).toMatchObject({ kind: 'returned', celebrate: false, net: -6 });
    expect(classifyOutcome(10, 10)).toMatchObject({ kind: 'even', celebrate: false, net: 0 });
  });

  it('labels partial returns as returns, not wins', () => {
    expect(outcomeLabel(classifyOutcome(0, 10))).toBe('No win');
    expect(outcomeLabel(classifyOutcome(4, 10))).toBe('Returned 4 of 10');
    expect(outcomeLabel(classifyOutcome(10, 10))).toBe('Returned 10 (your bet back)');
  });

  it('scales celebrations with the multiple of the bet', () => {
    expect(classifyOutcome(11, 10)).toMatchObject({ kind: 'win', celebrate: true });
    expect(classifyOutcome(10 * WIN_TIERS.big, 10)).toMatchObject({ kind: 'big', celebrate: true });
    expect(classifyOutcome(10 * WIN_TIERS.epic, 10)).toMatchObject({ kind: 'epic', celebrate: true });
    expect(outcomeLabel(classifyOutcome(2400, 20))).toBe('Epic win 2,400');
  });
});
