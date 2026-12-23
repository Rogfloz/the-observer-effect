import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import {
  db,
  leagueSettingsTable,
  playersTable,
  roundsTable,
  seasonPlayersTable,
  seasonsTable,
  type LeagueSettings,
  type Player,
  type Season,
  type SeasonPlayer,
} from "@workspace/db";
import { STARTING_BALANCE, getPayoutPreset } from "@workspace/game-engine";
import { ROUND_HISTORY_LIMIT, withNumberSuffix } from "./logic";

/** The shared database handle or an open transaction. */
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type Executor = typeof db | Tx;

/** Advisory-lock keys (transaction scoped). */
export const PROVISION_LOCK = 0x4f425301;
export const SEASON_LOCK = 0x4f425302;

export interface LeagueState {
  season: Season;
  settings: LeagueSettings;
}

export async function currentSeason(ex: Executor): Promise<Season | null> {
  const [season] = await ex.select().from(seasonsTable).orderBy(desc(seasonsTable.number)).limit(1);
  return season ?? null;
}

/** The current season and league settings, creating season 1 and the settings row on first use. */
export async function loadLeague(ex: Executor): Promise<LeagueState> {
  let [settings] = await ex.select().from(leagueSettingsTable).where(eq(leagueSettingsTable.id, 1));
  if (!settings) {
    await ex.insert(leagueSettingsTable).values({ id: 1 }).onConflictDoNothing();
    [settings] = await ex.select().from(leagueSettingsTable).where(eq(leagueSettingsTable.id, 1));
  }
  let season = await currentSeason(ex);
  if (!season) {
    await ex.insert(seasonsTable).values({ number: 1 }).onConflictDoNothing();
    season = await currentSeason(ex);
  }
  if (!settings || !season) throw new Error("The league could not be initialised.");
  return { season, settings };
}

export function leagueView({ season, settings }: LeagueState) {
  return {
    seasonNumber: season.number,
    seasonStartedAt: season.startedAt,
    presetId: getPayoutPreset(settings.presetId).id,
    presetChangedAt: settings.presetChangedAt,
  };
}

export function playerView(player: Player) {
  return {
    id: player.id,
    displayName: player.displayName,
    status: player.status,
    isAdmin: player.isAdmin,
    createdAt: player.createdAt,
  };
}

/** Gives a player a seat in a season with the starting balance (no-op if they already have one). */
export async function ensureSeat(ex: Executor, seasonId: number, playerId: number): Promise<void> {
  await ex
    .insert(seasonPlayersTable)
    .values({ seasonId, playerId, balance: STARTING_BALANCE })
    .onConflictDoNothing();
}

export async function getSeat(ex: Executor, seasonId: number, playerId: number): Promise<SeasonPlayer | null> {
  const [seat] = await ex
    .select()
    .from(seasonPlayersTable)
    .where(and(eq(seasonPlayersTable.seasonId, seasonId), eq(seasonPlayersTable.playerId, playerId)));
  return seat ?? null;
}

/** Locks the seat row for the rest of the transaction (creating it if needed). */
export async function lockSeat(tx: Tx, seasonId: number, playerId: number): Promise<SeasonPlayer> {
  await ensureSeat(tx, seasonId, playerId);
  const [seat] = await tx
    .select()
    .from(seasonPlayersTable)
    .where(and(eq(seasonPlayersTable.seasonId, seasonId), eq(seasonPlayersTable.playerId, playerId)))
    .for("update");
  if (!seat) throw new Error("Seat could not be locked.");
  return seat;
}

/** True when another player (case-insensitively) already uses this name. */
export async function isNameTaken(ex: Executor, name: string, exceptPlayerId?: number): Promise<boolean> {
  const conditions = [sql`lower(${playersTable.displayName}) = lower(${name})`];
  if (exceptPlayerId !== undefined) conditions.push(ne(playersTable.id, exceptPlayerId));
  const [row] = await ex
    .select({ id: playersTable.id })
    .from(playersTable)
    .where(and(...conditions))
    .limit(1);
  return !!row;
}

/** The name itself if free, otherwise "name 2", "name 3", … */
export async function uniqueDisplayName(ex: Executor, base: string): Promise<string> {
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? base : withNumberSuffix(base, n);
    if (!(await isNameTaken(ex, candidate))) return candidate;
  }
  throw new Error("No free display name found.");
}

export function seatStatsView(seat: SeasonPlayer) {
  return {
    spins: seat.spins,
    wagered: seat.wagered,
    returned: seat.returned,
    winningRounds: seat.winningRounds,
    biggestWin: seat.biggestWin,
    bonuses: seat.bonuses,
    featureCounts: seat.featureCounts,
    joinedAt: seat.joinedAt,
  };
}

/** The latest rounds of a season for one player, newest first. */
export async function recentRounds(ex: Executor, seasonId: number, playerId: number) {
  const rows = await ex
    .select({
      id: roundsTable.id,
      time: roundsTable.createdAt,
      reality: roundsTable.reality,
      totalBet: roundsTable.totalBet,
      basePayout: roundsTable.basePayout,
      bonusPayout: roundsTable.bonusPayout,
      totalPayout: roundsTable.totalPayout,
      feature: roundsTable.feature,
      scatters: roundsTable.scatters,
      balanceAfter: roundsTable.balanceAfter,
    })
    .from(roundsTable)
    .where(and(eq(roundsTable.playerId, playerId), eq(roundsTable.seasonId, seasonId)))
    .orderBy(desc(roundsTable.seq))
    .limit(ROUND_HISTORY_LIMIT);
  return rows;
}

/** The newest round of this season the player's browser has not finished showing. */
export async function pendingRound(ex: Executor, seasonId: number, playerId: number): Promise<unknown | null> {
  const [row] = await ex
    .select({ result: roundsTable.result })
    .from(roundsTable)
    .where(and(eq(roundsTable.playerId, playerId), eq(roundsTable.seasonId, seasonId), isNull(roundsTable.presentedAt)))
    .orderBy(desc(roundsTable.seq))
    .limit(1);
  return row?.result ?? null;
}
