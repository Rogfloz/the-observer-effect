/**
 * THE OBSERVER EFFECT — the pure game engine, shared by the browser game and
 * the friends-league API server. No DOM, no storage, no network: rounds are
 * generated completely from an injected RNG and validated with zod.
 *
 * Payout mathematics live in '@workspace/game-engine/math' (scripts only).
 */
export * from './types';
export * from './config';
export * from './rng';
export * from './evaluate';
export * from './generate';
export * from './presets';
export * from './schema';
