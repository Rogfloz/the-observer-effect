import { useSyncExternalStore } from 'react';
import { sfx } from '../audio/sfx';
import { lineBetFor } from '@workspace/game-engine';
import { leagueApi, refreshMembership, refreshStandings } from '@/league/api';
import { GameController } from './controller';
import { GameHub } from './hub';
import { LeagueController } from './league';
import { SAVE_KEY } from './save';
import type { GameActions, GameState, Settings } from './types';

let instance: GameHub | null = null;

/**
 * The single game store: solo practice (localStorage + crypto RNG) or the
 * friends league (rounds settled on the server), switched only while idle.
 */
export function getGame(): GameHub {
  if (instance) return instance;
  const solo = new GameController();
  const hub = new GameHub(
    solo,
    (_key, snapshot) =>
      new LeagueController({
        api: leagueApi,
        snapshot,
        getSettings: () => solo.getState().settings,
        requestRefresh: refreshMembership,
        onRoundFinished: refreshStandings,
      }),
  );
  instance = hub;

  if (typeof window !== 'undefined') {
    // Keep multiple tabs consistent (solo saves).
    window.addEventListener('storage', (event) => {
      if (event.key === null || event.key === SAVE_KEY) solo.handleExternalChange();
    });

    // Audio starts only after the first user interaction; settings sync automatically.
    sfx.installAutoUnlock();
    let lastSettings: Settings | null = null;
    const syncAudio = () => {
      const { settings } = hub.getState();
      if (settings === lastSettings) return;
      lastSettings = settings;
      sfx.configure({ enabled: settings.sound, volume: settings.volume, ambience: settings.ambience });
      sfx.setReality(settings.reality);
    };
    syncAudio();
    hub.subscribe(syncAudio);
  }
  return hub;
}

export interface GameHandle {
  state: GameState;
  actions: GameActions;
  /** True from the start of a round until finishRound() returns the game to idle. */
  isRoundActive: boolean;
  /** Idle, no preview open, nothing pending, and enough credits for the selected bet. */
  canSpin: boolean;
  /** Selected total bet ÷ 10 paylines. */
  lineBet: number;
}

export function useGame(): GameHandle {
  const game = getGame();
  const state = useSyncExternalStore(game.subscribe, game.getState, game.getState);
  const isRoundActive = state.phase !== 'idle';
  return {
    state,
    actions: game.actions,
    isRoundActive,
    canSpin:
      !isRoundActive && state.preview === null && !state.spinPending && !state.connecting && state.balance >= state.settings.totalBet,
    lineBet: lineBetFor(state.settings.totalBet),
  };
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeToSystemMotion(onChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

function readSystemMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export function useSystemPrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeToSystemMotion, readSystemMotion, () => false);
}

/** True when animation should be minimised: the in-game setting, or the OS preference when set to "system". */
export function useReducedMotion(): boolean {
  const { state } = useGame();
  const system = useSystemPrefersReducedMotion();
  const preference = state.settings.motion;
  return preference === 'reduced' || (preference === 'system' && system);
}
