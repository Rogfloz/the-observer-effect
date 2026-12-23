import {
  DEFAULT_PAYOUT_PRESET_ID,
  FEATURE_IDS,
  FEATURE_ORDER,
  HISTORY_LIMIT,
  createCryptoRng,
  generateRound,
  getPayoutPreset,
  isPayoutPresetId,
  parseRound,
  type FeatureId,
  type PayoutPresetId,
  type Reality,
  type Rng,
  type RoundResult,
} from '@workspace/game-engine';
import { createDefaultStats } from './save';
import { applyRoundToStats } from './session';
import type { GameState, HistoryEntry, SessionStats, Settings } from './types';

/**
 * League play: the server generates and settles every round in one
 * transaction (bet debited, full payout credited) before anything is shown.
 * This controller only animates the returned round:
 *
 *   idle ─spin()→ idle + spinPending ─response→ spinning → baseResult → (bonus → settlement) → idle
 *
 * While a round is on screen the displayed balance starts at
 * balanceAfter − totalPayout and rises as the base and bonus payouts are
 * revealed; finishRound() adopts the server's balanceAfter. Snapshots of
 * GET /me that arrive mid-round are queued until the game is idle again.
 */

/** The parts of GET /me the game needs (dates as ISO strings, as the API sends them). */
export interface LeagueSnapshot {
  seasonNumber: number;
  presetId: string;
  balance: number;
  stats: {
    spins: number;
    wagered: number;
    returned: number;
    winningRounds: number;
    biggestWin: number;
    bonuses: number;
    featureCounts: Record<string, number>;
    joinedAt: string;
  };
  history: Array<{
    id: string;
    time: string;
    reality: Reality;
    totalBet: number;
    basePayout: number;
    bonusPayout: number;
    totalPayout: number;
    feature: string | null;
    scatters: number;
    balanceAfter: number;
  }>;
  pendingRound: unknown;
}

export interface LeagueSpinResponse {
  round: unknown;
  balanceAfter: number;
  league: { seasonNumber: number; presetId: string };
}

/** `status` is the HTTP status, or null when the request never got an answer. */
export class LeagueApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = 'LeagueApiError';
  }
}

export interface LeagueApi {
  spin(input: { totalBet: number; reality: Reality }): Promise<LeagueSpinResponse>;
  markPresented(roundId: string): Promise<void>;
}

export interface LeagueControllerOptions {
  api: LeagueApi;
  snapshot: LeagueSnapshot;
  /** Bet, reality and audio settings are owned by the solo controller. */
  getSettings: () => Settings;
  /** Ask for a fresh GET /me snapshot (after errors and season changes). */
  requestRefresh: () => void;
  /** Called after each league round has been shown (e.g. to refresh standings). */
  onRoundFinished?: () => void;
  /** Separate RNG for feature previews; previews never touch the league. */
  previewRng?: Rng;
  now?: () => number;
}

export const seasonMessage = (seasonNumber: number) =>
  `Season ${seasonNumber} has started: everyone is back to 10,000 demo credits.`;
const NETWORK_MESSAGE = 'Connection problem. If the spin went through, it will appear in your history shortly.';
const SHORT_MESSAGE = 'Not enough credits for that bet. Your balance has been refreshed.';
const BAD_ROUND_MESSAGE = 'The league sent a round this page could not display. Your balance has been refreshed.';
const FAILED_MESSAGE = 'The league could not play that spin. Please try again.';

function asFeature(value: string | null): FeatureId | null {
  return value !== null && (FEATURE_IDS as readonly string[]).includes(value) ? (value as FeatureId) : null;
}

function toTime(iso: string, fallback: number): number {
  const time = Date.parse(iso);
  return Number.isFinite(time) ? time : fallback;
}

export function snapshotStats(snapshot: LeagueSnapshot, now: number): SessionStats {
  const s = snapshot.stats;
  const base = createDefaultStats(toTime(s.joinedAt, now));
  const featureCounts = { ...base.featureCounts };
  for (const id of FEATURE_IDS) featureCounts[id] = s.featureCounts[id] ?? 0;
  return {
    ...base,
    spins: s.spins,
    wagered: s.wagered,
    returned: s.returned,
    winningRounds: s.winningRounds,
    biggestWin: s.biggestWin,
    bonuses: s.bonuses,
    featureCounts,
  };
}

export function snapshotHistory(snapshot: LeagueSnapshot, now: number): HistoryEntry[] {
  return snapshot.history.map((entry) => ({
    ...entry,
    time: toTime(entry.time, now),
    feature: asFeature(entry.feature),
    recovered: false,
  }));
}

function presetOf(id: string, fallback: PayoutPresetId): PayoutPresetId {
  return isPayoutPresetId(id) ? id : fallback;
}

function roundIdOf(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const id = (value as { id?: unknown }).id;
  return typeof id === 'string' ? id : null;
}

export class LeagueController {
  private readonly api: LeagueApi;
  private readonly getSettings: () => Settings;
  private readonly requestRefresh: () => void;
  private readonly onRoundFinished: () => void;
  private readonly previewRng: Rng;
  private readonly now: () => number;
  private readonly listeners = new Set<() => void>();
  /** Rounds this page has started or explained, so a late snapshot never re-announces them. */
  private readonly knownRoundIds = new Set<string>();
  private state: GameState;
  private seasonNumber: number;
  private queued: LeagueSnapshot | null = null;
  /** Server balance after the round on screen (adopted at finishRound). */
  private settledBalance: number | null = null;
  /** Set when a spin response belongs to a newer season than the one on screen. */
  private seasonChangedTo: number | null = null;
  private requestToken = 0;
  private disposed = false;

  constructor(options: LeagueControllerOptions) {
    this.api = options.api;
    this.getSettings = options.getSettings;
    this.requestRefresh = options.requestRefresh;
    this.onRoundFinished = options.onRoundFinished ?? (() => {});
    this.previewRng = options.previewRng ?? createCryptoRng();
    this.now = options.now ?? (() => Date.now());

    const now = this.now();
    const snapshot = options.snapshot;
    this.seasonNumber = snapshot.seasonNumber;
    const history = snapshotHistory(snapshot, now);
    this.state = {
      mode: 'league',
      phase: 'idle',
      balance: snapshot.balance,
      round: null,
      lastRound: null,
      lastWin: history[0]?.totalPayout ?? 0,
      settings: options.getSettings(),
      stats: snapshotStats(snapshot, now),
      history,
      preview: null,
      recovery: null,
      warning: null,
      storageAvailable: true,
      spinPending: false,
      connecting: false,
      presetId: presetOf(snapshot.presetId, DEFAULT_PAYOUT_PRESET_ID),
    };
    this.state = { ...this.state, ...this.recoveryPatch(snapshot) };
  }

  /* ---------------------------------------------------------------- store API */

  getState = (): GameState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Idle, no preview open and no spin request in flight. */
  isIdle(): boolean {
    return this.state.phase === 'idle' && this.state.preview === null && !this.state.spinPending;
  }

  /** Stops reacting to late responses (sign-out, membership change). */
  dispose(): void {
    this.disposed = true;
    this.listeners.clear();
  }

  /** A fresh GET /me snapshot. Applied when idle, otherwise queued until the round ends. */
  applySnapshot(snapshot: LeagueSnapshot): void {
    if (this.disposed) return;
    if (!this.isIdle()) {
      this.queued = snapshot;
      return;
    }
    this.queued = null;
    this.adopt(snapshot);
  }

  /* ------------------------------------------------------------------ actions */

  spin(): boolean {
    if (this.disposed || !this.isIdle()) return false;
    const { totalBet, reality } = this.getSettings();
    if (this.state.balance < totalBet) return false;
    const token = ++this.requestToken;
    this.setState({ spinPending: true });
    this.api.spin({ totalBet, reality }).then(
      (response) => this.onSpinResponse(token, response),
      (error: unknown) => this.onSpinError(token, error),
    );
    return true;
  }

  reelsStopped(): void {
    const { phase, round } = this.state;
    if (phase !== 'spinning' || !round) return;
    this.setState({ phase: 'baseResult', balance: this.state.balance + round.basePayout });
  }

  beginBonus(): void {
    const { phase, round } = this.state;
    if (phase !== 'baseResult' || !round || !round.bonus) return;
    this.setState({ phase: 'bonus' });
  }

  completeBonus(): void {
    const { phase, round } = this.state;
    if (phase !== 'bonus' || !round) return;
    this.setState({ phase: 'settlement', balance: this.state.balance + round.bonusPayout });
  }

  finishRound(): void {
    const { phase, round } = this.state;
    if (!round || (phase !== 'baseResult' && phase !== 'bonus' && phase !== 'settlement')) return;
    const now = this.now();
    const balance = this.settledBalance ?? this.state.balance - round.totalBet + round.totalPayout;
    this.settledBalance = null;

    let { history, stats, warning } = this.state;
    const newSeason = this.seasonChangedTo;
    this.seasonChangedTo = null;
    if (newSeason !== null) {
      // The round already counts towards the new season.
      this.seasonNumber = newSeason;
      history = [];
      stats = createDefaultStats(now);
      warning = seasonMessage(newSeason);
    }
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
      recovered: false,
    };
    this.setState({
      phase: 'idle',
      round: null,
      lastRound: round,
      lastWin: round.totalPayout,
      balance,
      history: [entry, ...history].slice(0, HISTORY_LIMIT),
      stats: applyRoundToStats(stats, round),
      warning,
    });
    this.api.markPresented(round.id).catch(() => {});
    this.onRoundFinished();
    if (newSeason !== null) this.requestRefresh();
    this.flushQueued();
  }

  startPreview(feature: FeatureId): void {
    if (!this.isIdle() || !FEATURE_ORDER.includes(feature)) return;
    const { totalBet, reality } = this.getSettings();
    // Same tables as real league rounds, but a separate RNG and nothing is sent anywhere.
    const round = generateRound({
      rng: this.previewRng,
      totalBet,
      reality,
      now: this.now(),
      forceFeature: feature,
      baseWeights: getPayoutPreset(this.state.presetId).baseWeights,
    });
    this.setState({ preview: { feature, round } });
  }

  endPreview(): void {
    if (!this.state.preview) return;
    this.setState({ preview: null });
    this.flushQueued();
  }

  dismissRecovery(): void {
    this.setState({ recovery: null });
  }

  dismissWarning(): void {
    this.setState({ warning: null });
  }

  /* ---------------------------------------------------------------- internals */

  private onSpinResponse(token: number, response: LeagueSpinResponse): void {
    if (this.disposed || token !== this.requestToken) return;
    const round: RoundResult | null = parseRound(response.round);
    if (!round || !Number.isFinite(response.balanceAfter)) {
      this.setState({ spinPending: false, warning: BAD_ROUND_MESSAGE });
      this.requestRefresh();
      this.flushQueued();
      return;
    }
    this.knownRoundIds.add(round.id);
    if (response.league.seasonNumber !== this.seasonNumber) this.seasonChangedTo = response.league.seasonNumber;
    this.settledBalance = response.balanceAfter;
    this.setState({
      spinPending: false,
      phase: 'spinning',
      round,
      balance: response.balanceAfter - round.totalPayout,
      presetId: presetOf(response.league.presetId, this.state.presetId),
    });
  }

  private onSpinError(token: number, error: unknown): void {
    if (this.disposed || token !== this.requestToken) return;
    const status = error instanceof LeagueApiError ? error.status : null;
    let warning: string | null;
    if (status === null) warning = NETWORK_MESSAGE;
    else if (status === 409) warning = SHORT_MESSAGE;
    // Signed out or no longer approved: the membership refresh switches the game to solo and explains why.
    else if (status === 401 || status === 403) warning = null;
    else warning = FAILED_MESSAGE;
    this.setState({ spinPending: false, warning: warning ?? this.state.warning });
    this.requestRefresh();
    this.flushQueued();
  }

  private flushQueued(): void {
    if (!this.queued || !this.isIdle()) return;
    const snapshot = this.queued;
    this.queued = null;
    this.adopt(snapshot);
  }

  private adopt(snapshot: LeagueSnapshot): void {
    const sameSeason = snapshot.seasonNumber === this.seasonNumber;
    // Older than what this page has already shown (e.g. fetched before the last spin).
    if (sameSeason && snapshot.stats.spins < this.state.stats.spins) return;
    const now = this.now();
    const patch: Partial<GameState> = {
      balance: snapshot.balance,
      stats: snapshotStats(snapshot, now),
      history: snapshotHistory(snapshot, now),
      presetId: presetOf(snapshot.presetId, this.state.presetId),
    };
    if (!sameSeason) {
      patch.warning = seasonMessage(snapshot.seasonNumber);
      patch.lastRound = null;
      patch.lastWin = 0;
      this.seasonNumber = snapshot.seasonNumber;
    }
    this.setState({ ...patch, ...this.recoveryPatch(snapshot) });
  }

  /** A round of this season that was never shown to the end (the page closed mid-round). */
  private recoveryPatch(snapshot: LeagueSnapshot): Partial<GameState> {
    const id = roundIdOf(snapshot.pendingRound);
    if (id === null || this.knownRoundIds.has(id)) return {};
    this.knownRoundIds.add(id);
    const round = parseRound(snapshot.pendingRound);
    this.api.markPresented(id).catch(() => {});
    if (!round) return {};
    return {
      recovery: { source: 'league', roundId: round.id, totalBet: round.totalBet, totalPayout: round.totalPayout, feature: round.feature },
      lastRound: round,
      lastWin: round.totalPayout,
    };
  }

  private setState(patch: Partial<GameState>): void {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }
}
