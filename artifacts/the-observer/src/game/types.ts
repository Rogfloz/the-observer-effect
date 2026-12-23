import type { FeatureId, PayoutPresetId, Reality, RoundResult } from '@workspace/game-engine';

/**
 * Session and UI types for the browser game. Engine types (symbols, boards,
 * rounds, bonuses) live in @workspace/game-engine and are re-exported from
 * src/game/index.ts.
 */

/* ----------------------------------------------------------------------------
 * Session / UI state
 * ------------------------------------------------------------------------- */

/** idle → spinning → baseResult → (bonus → settlement) → idle */
export type GamePhase = 'idle' | 'spinning' | 'baseResult' | 'bonus' | 'settlement';

export type MotionPreference = 'system' | 'reduced' | 'full';

export interface Settings {
  /** Master sound on/off. */
  sound: boolean;
  /** 0–1. */
  volume: number;
  /** Reality ambience bed on/off. */
  ambience: boolean;
  /** 'system' follows the OS prefers-reduced-motion setting. */
  motion: MotionPreference;
  /** Selected visual reality for base spins. */
  reality: Reality;
  /** One of BETS. */
  totalBet: number;
}

export interface SessionStats {
  spins: number;
  wagered: number;
  returned: number;
  /** Rounds with any payout above zero. */
  winningRounds: number;
  biggestWin: number;
  bonuses: number;
  featureCounts: Record<FeatureId, number>;
  startedAt: number;
}

export interface HistoryEntry {
  id: string;
  time: number;
  reality: Reality;
  totalBet: number;
  basePayout: number;
  bonusPayout: number;
  totalPayout: number;
  feature: FeatureId | null;
  scatters: number;
  balanceAfter: number;
  /** True when the round was settled after a reload. */
  recovered: boolean;
}

/** How far a persisted round has been settled. */
export type PendingStage = 'spinning' | 'baseSettled' | 'bonusSettled';

/**
 * Shown after a round that was still in progress when the page closed has been
 * settled: by this browser from its save (solo), or already by the league
 * server at spin time (league).
 */
export type RecoveryNotice =
  | {
      source: 'browser';
      roundId: string;
      totalBet: number;
      totalPayout: number;
      /** Credits added during recovery (the parts that had not been paid yet). */
      creditedNow: number;
      feature: FeatureId | null;
      stage: PendingStage;
    }
  | {
      source: 'league';
      roundId: string;
      totalBet: number;
      totalPayout: number;
      feature: FeatureId | null;
    };

/** An isolated feature preview. Never touches balance, history or stats. */
export interface PreviewSession {
  feature: FeatureId;
  round: RoundResult;
}

/** Solo practice (this browser) or the friends league (server-settled rounds). */
export type GameMode = 'solo' | 'league';

export interface GameState {
  mode: GameMode;
  phase: GamePhase;
  balance: number;
  /** The active round (null while idle). */
  round: RoundResult | null;
  /** The most recently completed round, kept on screen while idle. */
  lastRound: RoundResult | null;
  /** Total payout of the most recently completed round. */
  lastWin: number;
  settings: Settings;
  stats: SessionStats;
  /** Newest first. */
  history: HistoryEntry[];
  preview: PreviewSession | null;
  recovery: RecoveryNotice | null;
  /** A dismissible notice: storage problems, league connection problems, season changes. */
  warning: string | null;
  storageAvailable: boolean;
  /** League only: the spin request is waiting for the server (the phase stays idle). */
  spinPending: boolean;
  /** Signed in, but the league membership is still loading: spins wait until it is known. */
  connecting: boolean;
  /** Payout preset the rounds use. Solo practice always uses Balanced. */
  presetId: PayoutPresetId;
}

export interface GameActions {
  /** idle → spinning (solo), or starts the server request (league). Returns false if not allowed. */
  spin(): boolean;
  /** spinning → baseResult. Credits the base payout once. Call when the reels have stopped. */
  reelsStopped(): void;
  /** baseResult → bonus (only when the round has a bonus). */
  beginBonus(): void;
  /** bonus → settlement. Credits the bonus payout once. */
  completeBonus(): void;
  /** baseResult | bonus | settlement → idle. Settles anything unpaid, records history. */
  finishRound(): void;
  setBet(totalBet: number): void;
  setReality(reality: Reality): void;
  updateSettings(patch: Partial<Pick<Settings, 'sound' | 'volume' | 'ambience' | 'motion'>>): void;
  /** Solo only: free reset back to STARTING_BALANCE; also starts new session statistics. */
  resetCredits(): void;
  /** Solo only. */
  clearHistory(): void;
  /** Launch an isolated feature preview (idle only). */
  startPreview(feature: FeatureId): void;
  endPreview(): void;
  dismissRecovery(): void;
  dismissWarning(): void;
}
