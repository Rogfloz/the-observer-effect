/**
 * Public entry point for the UI. Game logic lives entirely in src/game and is
 * independent of rendering; components consume it through useGame().
 */
export * from '@workspace/game-engine';
export * from './types';
export { classifyOutcome, formatCredits, outcomeLabel, type Outcome, type OutcomeKind } from './outcome';
export { buildRules, featureShare, weightBreakdown, type RulesSection, type WeightRow } from './rules';
export { getGame, useGame, useReducedMotion, useSystemPrefersReducedMotion, type GameHandle } from './useGame';
export type { MembershipTarget } from './hub';
