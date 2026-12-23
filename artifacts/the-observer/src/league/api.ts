import {
  createSpin,
  getGetLeaderboardQueryKey,
  getGetMeQueryKey,
  getListPlayersQueryKey,
  markRoundPresented,
} from '@workspace/api-client-react';
import { LeagueApiError, type LeagueApi } from '@/game/league';
import { queryClient } from '@/lib/queryClient';

/** HTTP status of a failed API call, or null when the server never answered. */
export function statusOf(error: unknown): number | null {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number') return status;
  }
  return null;
}

/** The error message the API sent, if any. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'object' && error !== null && 'data' in error) {
    const data = (error as { data?: unknown }).data;
    if (typeof data === 'object' && data !== null && typeof (data as { error?: unknown }).error === 'string') {
      return (data as { error: string }).error;
    }
  }
  return statusOf(error) === null ? 'Could not reach the league. Check your connection and try again.' : fallback;
}

/** Cookie-authenticated league calls used by the game controller. */
export const leagueApi: LeagueApi = {
  async spin(input) {
    try {
      const result = await createSpin(input);
      return { round: result.round, balanceAfter: result.balanceAfter, league: result.league };
    } catch (error) {
      throw new LeagueApiError(error instanceof Error ? error.message : 'Spin failed', statusOf(error));
    }
  },
  async markPresented(roundId) {
    await markRoundPresented(roundId);
  },
};

/** Re-fetch the signed-in player's membership and seat. */
export function refreshMembership(): void {
  void queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
}

/** Re-fetch the standings (only active queries actually refetch). */
export function refreshStandings(): void {
  void queryClient.invalidateQueries({ queryKey: getGetLeaderboardQueryKey() });
}

/** Re-fetch everything league-related. */
export function refreshLeague(): void {
  refreshMembership();
  refreshStandings();
  void queryClient.invalidateQueries({ queryKey: getListPlayersQueryKey() });
}
