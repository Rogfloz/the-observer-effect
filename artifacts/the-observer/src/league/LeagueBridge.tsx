import { useEffect, useState } from 'react';
import type { Me } from '@workspace/api-client-react';
import { getGame } from '@/game';
import type { LeagueSnapshot } from '@/game/league';
import { useMembership } from './hooks';

/** If sign-in state never loads (e.g. blocked network), fall back to solo play. */
const AUTH_TIMEOUT_MS = 4000;

export function toSnapshot(me: Me): LeagueSnapshot | null {
  if (!me.seat) return null;
  return {
    seasonNumber: me.league.seasonNumber,
    presetId: me.league.presetId,
    balance: me.seat.balance,
    stats: me.seat.stats,
    history: me.seat.history,
    pendingRound: me.seat.pendingRound,
  };
}

/** Tells the game which mode to play in, from the sign-in and membership state. Renders nothing. */
export function LeagueBridge() {
  const { status, me, userId } = useMembership();
  const [authTimedOut, setAuthTimedOut] = useState(false);

  useEffect(() => {
    if (status !== 'loading') return;
    const timer = window.setTimeout(() => setAuthTimedOut(true), AUTH_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    const game = getGame();
    if (status === 'loading') {
      game.setMembership(authTimedOut ? { kind: 'solo' } : { kind: 'connecting' });
      return;
    }
    if (status === 'connecting') {
      game.setMembership({ kind: 'connecting' });
      return;
    }
    const snapshot = status === 'approved' && me && userId ? toSnapshot(me) : null;
    game.setMembership(snapshot && userId ? { kind: 'league', key: userId, snapshot } : { kind: 'solo' });
  }, [status, me, userId, authTimedOut]);

  return null;
}
