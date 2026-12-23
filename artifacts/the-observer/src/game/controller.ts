import {
  DEFAULT_PAYOUT_PRESET_ID,
  FEATURE_ORDER,
  REALITIES,
  STARTING_BALANCE,
  createCryptoRng,
  generateRound,
  isValidBet,
  type FeatureId,
  type Reality,
  type Rng,
  type RoundResult,
} from '@workspace/game-engine';
import { createDefaultSave, createDefaultStats, parseSave, SAVE_KEY, serializeSave, type LoadResult, type PendingRound, type SaveData } from './save';
import { finishPendingRound, settleBase, settleBonus, startRound } from './session';
import type { GameActions, GameState, MotionPreference, RecoveryNotice, Settings } from './types';

/**
 * The game state machine:  idle → spinning → baseResult → (bonus → settlement) → idle
 *
 * - spin() generates the COMPLETE round (base board, trigger, every bonus board)
 *   and persists it together with the bet debit in a single write.
 * - The UI animates that stored result and reports progress back
 *   (reelsStopped, beginBonus, completeBonus, finishRound).
 * - Credits are applied by idempotent transitions keyed on the stored stage,
 *   so each payout is credited exactly once — including after a reload, when a
 *   pending round is settled on startup.
 * - Feature previews run on their own RNG and are never persisted.
 */

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** In-memory Storage for tests (and as a reference implementation). */
export class MemoryStorage implements StorageLike {
  private readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? (this.data.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

export function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const probe = '__the_observer_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

const NO_STORAGE_WARNING = 'Browser storage is unavailable, so progress will not be kept after this page closes.';
const WRITE_FAILED_WARNING =
  'Progress could not be saved in this browser (storage is full or blocked). Play continues, but this session may not survive a reload.';

const MOTION_VALUES: readonly MotionPreference[] = ['system', 'reduced', 'full'];

export interface ControllerOptions {
  /** Defaults to window.localStorage. Pass null to disable persistence. */
  storage?: StorageLike | null;
  /** Game RNG. Defaults to crypto.getRandomValues. */
  rng?: Rng;
  /** Separate RNG for feature previews, so previews never touch the game's random stream. */
  previewRng?: Rng;
  now?: () => number;
}

type SettingsPatch = Partial<Pick<Settings, 'sound' | 'volume' | 'ambience' | 'motion'>>;

export class GameController {
  private readonly storage: StorageLike | null;
  private readonly rng: Rng;
  private readonly previewRng: Rng;
  private readonly now: () => number;
  private readonly listeners = new Set<() => void>();
  private save: SaveData;
  private state: GameState;
  readonly actions: GameActions;

  constructor(options: ControllerOptions = {}) {
    this.storage = options.storage === undefined ? getBrowserStorage() : options.storage;
    this.rng = options.rng ?? createCryptoRng();
    this.previewRng = options.previewRng ?? createCryptoRng();
    this.now = options.now ?? (() => Date.now());

    const loaded = this.load(null);
    const warnings = [...loaded.warnings];
    let save = loaded.save;
    let recovery: RecoveryNotice | null = null;
    let lastRound: RoundResult | null = null;

    // A round was still in progress when the page closed: settle it exactly once.
    if (save.pendingRound) {
      const recovered = this.recover(save, save.pendingRound);
      save = recovered.save;
      recovery = recovered.notice;
      lastRound = recovered.round;
    }

    this.save = save;
    if (this.storage === null) {
      warnings.push(NO_STORAGE_WARNING);
    } else if ((loaded.fresh || loaded.warnings.length > 0 || recovery !== null) && !this.write(save)) {
      warnings.push(WRITE_FAILED_WARNING);
    }

    this.state = {
      mode: 'solo',
      phase: 'idle',
      balance: save.balance,
      round: null,
      lastRound,
      lastWin: recovery ? recovery.totalPayout : (save.history[0]?.totalPayout ?? 0),
      settings: save.settings,
      stats: save.stats,
      history: save.history,
      preview: null,
      recovery,
      warning: warnings.length > 0 ? warnings.join(' ') : null,
      storageAvailable: this.storage !== null,
      spinPending: false,
      connecting: false,
      presetId: DEFAULT_PAYOUT_PRESET_ID,
    };

    this.actions = Object.freeze<GameActions>({
      spin: () => this.spin(),
      reelsStopped: () => this.reelsStopped(),
      beginBonus: () => this.beginBonus(),
      completeBonus: () => this.completeBonus(),
      finishRound: () => this.finishRound(),
      setBet: (totalBet: number) => this.setBet(totalBet),
      setReality: (reality: Reality) => this.setReality(reality),
      updateSettings: (patch: SettingsPatch) => this.updateSettings(patch),
      resetCredits: () => this.resetCredits(),
      clearHistory: () => this.clearHistory(),
      startPreview: (feature: FeatureId) => this.startPreview(feature),
      endPreview: () => this.endPreview(),
      dismissRecovery: () => this.setState({ recovery: null }),
      dismissWarning: () => this.setState({ warning: null }),
    });
  }

  /* ---------------------------------------------------------------- store API */

  getState = (): GameState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Another tab changed storage: adopt its balance/settings/history while idle. */
  handleExternalChange(): void {
    if (!this.isIdle() || !this.storage) return;
    this.adopt(this.sync());
  }

  /* ------------------------------------------------------------------ actions */

  private spin(): boolean {
    if (!this.isIdle()) return false;
    let save = this.sync();
    const patch: Partial<GameState> = {};

    // A round left unfinished by another tab or window is settled before a new one starts.
    if (save.pendingRound) {
      const recovered = this.recover(save, save.pendingRound);
      save = recovered.save;
      patch.recovery = recovered.notice;
      patch.lastRound = recovered.round;
      patch.lastWin = recovered.round.totalPayout;
    }

    const totalBet = save.settings.totalBet;
    if (save.balance < totalBet) {
      if (patch.recovery) this.commit(save, patch);
      return false;
    }

    const round = generateRound({ rng: this.rng, totalBet, reality: save.settings.reality, now: this.now() });
    this.commit(startRound(save, round), { ...patch, phase: 'spinning', round });
    return true;
  }

  private reelsStopped(): void {
    const { phase, round } = this.state;
    if (phase !== 'spinning' || !round) return;
    const save = this.sync();
    if (save.pendingRound?.result.id !== round.id) return this.abandon(save, round);
    this.commit(settleBase(save, round.id), { phase: 'baseResult' });
  }

  private beginBonus(): void {
    const { phase, round } = this.state;
    if (phase !== 'baseResult' || !round || !round.bonus) return;
    this.setState({ phase: 'bonus' });
  }

  private completeBonus(): void {
    const { phase, round } = this.state;
    if (phase !== 'bonus' || !round) return;
    const save = this.sync();
    if (save.pendingRound?.result.id !== round.id) return this.abandon(save, round);
    this.commit(settleBonus(save, round.id), { phase: 'settlement' });
  }

  private finishRound(): void {
    const { phase, round } = this.state;
    if (!round || (phase !== 'baseResult' && phase !== 'bonus' && phase !== 'settlement')) return;
    const save = this.sync();
    if (save.pendingRound?.result.id !== round.id) return this.abandon(save, round);
    const finished = finishPendingRound(save, round.id, this.now(), false);
    this.commit(finished.save, { phase: 'idle', round: null, lastRound: round, lastWin: round.totalPayout });
  }

  private setBet(totalBet: number): void {
    if (!this.isIdle() || !isValidBet(totalBet)) return;
    const save = this.sync();
    this.commit({ ...save, settings: { ...save.settings, totalBet } });
  }

  private setReality(reality: Reality): void {
    if (!this.isIdle() || !REALITIES.includes(reality)) return;
    const save = this.sync();
    this.commit({ ...save, settings: { ...save.settings, reality } });
  }

  private updateSettings(patch: SettingsPatch): void {
    const save = this.sync();
    const settings: Settings = { ...save.settings };
    if (typeof patch.sound === 'boolean') settings.sound = patch.sound;
    if (typeof patch.ambience === 'boolean') settings.ambience = patch.ambience;
    if (typeof patch.volume === 'number' && Number.isFinite(patch.volume)) {
      settings.volume = Math.min(1, Math.max(0, patch.volume));
    }
    if (patch.motion && MOTION_VALUES.includes(patch.motion)) settings.motion = patch.motion;
    this.commit({ ...save, settings });
  }

  private resetCredits(): void {
    if (!this.isIdle()) return;
    let save = this.sync();
    const patch: Partial<GameState> = { lastWin: 0 };
    if (save.pendingRound) {
      const recovered = this.recover(save, save.pendingRound);
      save = recovered.save;
      patch.recovery = recovered.notice;
    }
    this.commit({ ...save, balance: STARTING_BALANCE, stats: createDefaultStats(this.now()) }, patch);
  }

  private clearHistory(): void {
    if (!this.isIdle()) return;
    const save = this.sync();
    this.commit({ ...save, history: [] });
  }

  private startPreview(feature: FeatureId): void {
    if (!this.isIdle() || !FEATURE_ORDER.includes(feature)) return;
    const { totalBet, reality } = this.save.settings;
    // Isolated sandbox: separate RNG, nothing persisted, no balance/history/stats changes.
    const round = generateRound({ rng: this.previewRng, totalBet, reality, now: this.now(), forceFeature: feature });
    this.setState({ preview: { feature, round } });
  }

  private endPreview(): void {
    if (this.state.preview) this.setState({ preview: null });
  }

  /* ---------------------------------------------------------------- internals */

  private isIdle(): boolean {
    return this.state.phase === 'idle' && this.state.preview === null;
  }

  private recover(save: SaveData, pending: PendingRound): { save: SaveData; notice: RecoveryNotice; round: RoundResult } {
    const finished = finishPendingRound(save, pending.result.id, this.now(), true);
    return {
      save: finished.save,
      round: pending.result,
      notice: {
        source: 'browser',
        roundId: pending.result.id,
        totalBet: pending.result.totalBet,
        totalPayout: pending.result.totalPayout,
        creditedNow: finished.credited,
        feature: pending.result.feature,
        stage: pending.stage,
      },
    };
  }

  /** The active round was settled elsewhere (another tab): stop presenting it without crediting anything. */
  private abandon(save: SaveData, round: RoundResult): void {
    this.adopt(save, { phase: 'idle', round: null, lastRound: round, lastWin: round.totalPayout });
  }

  private load(fallback: SaveData | null): LoadResult {
    if (!this.storage) {
      return fallback
        ? { save: fallback, warnings: [], fresh: false }
        : { save: createDefaultSave(this.now()), warnings: [], fresh: true };
    }
    let raw: string | null;
    try {
      raw = this.storage.getItem(SAVE_KEY);
    } catch {
      return fallback
        ? { save: fallback, warnings: [], fresh: false }
        : { save: createDefaultSave(this.now()), warnings: [NO_STORAGE_WARNING], fresh: true };
    }
    return parseSave(raw, this.now());
  }

  /** Re-reads storage so changes made by another tab are respected before every mutation. */
  private sync(): SaveData {
    if (!this.storage) return this.save;
    const loaded = this.load(this.save);
    if (loaded.warnings.length > 0) this.state = { ...this.state, warning: loaded.warnings.join(' ') };
    return loaded.save;
  }

  private write(save: SaveData): boolean {
    if (!this.storage) return false;
    try {
      this.storage.setItem(SAVE_KEY, serializeSave(save));
      return true;
    } catch {
      return false;
    }
  }

  private commit(save: SaveData, patch: Partial<GameState> = {}): void {
    const written = this.storage ? this.write(save) : true;
    this.adopt(save, written ? patch : { warning: WRITE_FAILED_WARNING, ...patch });
  }

  private adopt(save: SaveData, patch: Partial<GameState> = {}): void {
    this.save = save;
    this.setState({ balance: save.balance, settings: save.settings, stats: save.stats, history: save.history, ...patch });
  }

  private setState(patch: Partial<GameState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }
}
