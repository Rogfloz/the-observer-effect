import type { FeatureId, Reality } from '@workspace/game-engine';
import type { GameController } from './controller';
import type { LeagueController, LeagueSnapshot } from './league';
import type { GameActions, GameState, Settings } from './types';

/**
 * Which game the page should be playing, derived from the sign-in and league
 * membership state:
 * - solo: signed out, waiting for approval, removed, or the league is unreachable
 * - connecting: signed in, membership still loading (spins wait)
 * - league: approved; `key` identifies the signed-in account
 */
export type MembershipTarget =
  | { kind: 'solo' }
  | { kind: 'connecting' }
  | { kind: 'league'; key: string; snapshot: LeagueSnapshot };

type SettingsPatch = Partial<Pick<Settings, 'sound' | 'volume' | 'ambience' | 'motion'>>;

/**
 * The single game store the UI talks to. Routes every action to the solo
 * controller or the league controller and switches between them only while
 * the active game is idle, so a round on screen is never cut off.
 * Settings (bet, reality, audio, motion) always live in the solo controller.
 */
export class GameHub {
  private readonly listeners = new Set<() => void>();
  private league: LeagueController | null = null;
  private leagueKey: string | null = null;
  private unsubscribeLeague: (() => void) | null = null;
  private target: MembershipTarget = { kind: 'solo' };
  private state: GameState;
  private composedFrom: { solo: GameState; league: GameState | null; connecting: boolean } | null = null;
  readonly actions: GameActions;

  constructor(
    private readonly solo: GameController,
    private readonly createLeague: (key: string, snapshot: LeagueSnapshot) => LeagueController,
  ) {
    this.state = this.compose();
    solo.subscribe(() => this.update());

    const ifLeagueIdle = (fn: () => void) => () => {
      if (!this.league || this.league.isIdle()) fn();
    };
    this.actions = Object.freeze<GameActions>({
      spin: () => {
        if (this.league) return this.league.spin();
        if (this.target.kind === 'connecting') return false;
        return this.solo.actions.spin();
      },
      reelsStopped: () => (this.league ? this.league.reelsStopped() : this.solo.actions.reelsStopped()),
      beginBonus: () => (this.league ? this.league.beginBonus() : this.solo.actions.beginBonus()),
      completeBonus: () => (this.league ? this.league.completeBonus() : this.solo.actions.completeBonus()),
      finishRound: () => (this.league ? this.league.finishRound() : this.solo.actions.finishRound()),
      setBet: (totalBet: number) => ifLeagueIdle(() => this.solo.actions.setBet(totalBet))(),
      setReality: (reality: Reality) => ifLeagueIdle(() => this.solo.actions.setReality(reality))(),
      updateSettings: (patch: SettingsPatch) => this.solo.actions.updateSettings(patch),
      resetCredits: () => {
        if (!this.league) this.solo.actions.resetCredits();
      },
      clearHistory: () => {
        if (!this.league) this.solo.actions.clearHistory();
      },
      startPreview: (feature: FeatureId) => (this.league ? this.league.startPreview(feature) : this.solo.actions.startPreview(feature)),
      endPreview: () => (this.league ? this.league.endPreview() : this.solo.actions.endPreview()),
      dismissRecovery: () => (this.league ? this.league.dismissRecovery() : this.solo.actions.dismissRecovery()),
      dismissWarning: () => (this.league ? this.league.dismissWarning() : this.solo.actions.dismissWarning()),
    });
  }

  getState = (): GameState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** The solo controller (storage events from other tabs). */
  get soloController(): GameController {
    return this.solo;
  }

  setMembership(target: MembershipTarget): void {
    this.target = target;
    if (target.kind === 'league' && this.league && this.leagueKey === target.key) {
      this.league.applySnapshot(target.snapshot);
    }
    this.update();
  }

  /* ---------------------------------------------------------------- internals */

  private activeIsIdle(): boolean {
    if (this.league) return this.league.isIdle();
    const solo = this.solo.getState();
    return solo.phase === 'idle' && solo.preview === null;
  }

  /** Moves towards the target game, but only while nothing is on screen. */
  private reconcile(): void {
    const target = this.target;
    if (target.kind === 'league') {
      if (this.league && this.leagueKey === target.key) return;
      if (!this.activeIsIdle()) return;
      this.dropLeague();
      const league = this.createLeague(target.key, target.snapshot);
      this.league = league;
      this.leagueKey = target.key;
      this.unsubscribeLeague = league.subscribe(() => this.update());
      return;
    }
    if (this.league && this.league.isIdle()) this.dropLeague();
  }

  private dropLeague(): void {
    if (!this.league) return;
    this.unsubscribeLeague?.();
    this.unsubscribeLeague = null;
    this.league.dispose();
    this.league = null;
    this.leagueKey = null;
  }

  private update(): void {
    this.reconcile();
    const next = this.compose();
    if (next === this.state) return;
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }

  /** Combines the active game with the shared settings; returns the same object when nothing changed. */
  private compose(): GameState {
    const solo = this.solo.getState();
    const league = this.league ? this.league.getState() : null;
    const connecting = !league && this.target.kind === 'connecting';
    const from = this.composedFrom;
    if (from && from.solo === solo && from.league === league && from.connecting === connecting) return this.state;
    this.composedFrom = { solo, league, connecting };
    if (league) return { ...league, mode: 'league', settings: solo.settings, connecting: false };
    return connecting === solo.connecting ? solo : { ...solo, connecting };
  }
}
