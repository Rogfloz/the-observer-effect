import { useAuth } from '@clerk/react';
import {
  getGetLeaderboardQueryKey,
  getGetMeQueryKey,
  getListPlayersQueryKey,
  useGetLeaderboard,
  useGetMe,
  useListPlayers,
  useSetPayoutPreset,
  useStartSeason,
  useUpdateMe,
  useUpdatePlayerStatus,
  type Me,
} from '@workspace/api-client-react';
import { refreshLeague, refreshMembership, refreshStandings } from './api';

export type MembershipStatus = 'loading' | 'signedOut' | 'connecting' | 'pending' | 'approved' | 'removed' | 'unavailable';

export interface Membership {
  status: MembershipStatus;
  /** Clerk user id while signed in. */
  userId: string | null;
  /** The latest GET /me answer (kept through a failed refetch). */
  me: Me | null;
  isAdmin: boolean;
  refetch: () => void;
}

/**
 * The signed-in player's league membership. Polls every 10 s while waiting for
 * approval (so approval shows up without a reload) and every 30 s otherwise.
 */
export function useMembership(): Membership {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const enabled = isLoaded && !!isSignedIn && !!userId;
  const query = useGetMe({
    query: {
      // The account id is part of the key so one account's data is never shown to another.
      queryKey: [...getGetMeQueryKey(), userId ?? 'signed-out'],
      enabled,
      refetchInterval: (q) => (q.state.data?.player.status === 'pending' ? 10_000 : 30_000),
      refetchOnWindowFocus: true,
      retry: 2,
    },
  });

  const me = enabled ? (query.data ?? null) : null;
  let status: MembershipStatus;
  if (!isLoaded) status = 'loading';
  else if (!isSignedIn || !userId) status = 'signedOut';
  else if (me) status = me.player.status;
  else if (query.isError) status = 'unavailable';
  else status = 'connecting';

  return {
    status,
    userId: enabled ? userId : null,
    me,
    isAdmin: !!me?.player.isAdmin,
    refetch: () => void query.refetch(),
  };
}

/** Season standings (approved players only). Polls while shown. */
export function useLeaderboard(enabled: boolean) {
  return useGetLeaderboard({
    query: { queryKey: getGetLeaderboardQueryKey(), enabled, refetchInterval: enabled ? 15_000 : false },
  });
}

/** Every player including join requests (Master Admin only). */
export function useAdminPlayers(enabled: boolean) {
  return useListPlayers({
    query: { queryKey: getListPlayersQueryKey(), enabled, refetchInterval: enabled ? 15_000 : false },
  });
}

/** Change your display name. */
export function useRename() {
  return useUpdateMe({
    mutation: {
      onSuccess: () => {
        refreshMembership();
        refreshStandings();
      },
    },
  });
}

/** Approve, remove or restore a player (Master Admin). Variables: { playerId, data: { status } }. */
export function usePlayerStatus() {
  return useUpdatePlayerStatus({ mutation: { onSuccess: () => refreshLeague() } });
}

/** Choose the payout preset (Master Admin). Variables: { data: { presetId } }. */
export function usePayoutPreset() {
  return useSetPayoutPreset({ mutation: { onSuccess: () => refreshLeague() } });
}

/** End the season and start the next one (Master Admin). */
export function useNewSeason() {
  return useStartSeason({ mutation: { onSuccess: () => refreshLeague() } });
}
