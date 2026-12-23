import { and, asc, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { Logger } from "pino";
import { clerkClient } from "@clerk/express";
import {
  db,
  leagueSettingsTable,
  playersTable,
  roundsTable,
  seasonPlayersTable,
  seasonsTable,
  type Player,
  type PlayerStatus,
} from "@workspace/db";
import {
  STARTING_BALANCE,
  createCryptoRng,
  generateRound,
  getPayoutPreset,
  type PayoutPresetId,
  type Reality,
  type RoundResult,
} from "@workspace/game-engine";
import { ROUND_HISTORY_LIMIT, applyRound, cleanDisplayName, deriveDisplayName, rankStandings } from "./logic";
import {
  PROVISION_LOCK,
  SEASON_LOCK,
  currentSeason,
  ensureSeat,
  getSeat,
  isNameTaken,
  leagueView,
  loadLeague,
  lockSeat,
  pendingRound,
  playerView,
  recentRounds,
  seatStatsView,
  uniqueDisplayName,
  type LeagueState,
} from "./store";

/** Server-side game randomness (crypto.getRandomValues). */
const rng = createCryptoRng();

/* -------------------------------------------------------------- players */

function isNotFound(err: unknown): boolean {
  return typeof err === "object" && err !== null && (err as { status?: unknown }).status === 404;
}

/**
 * The sign-in profile, or null when the account no longer exists (a deleted
 * account can still hold a session token for up to a minute).
 */
async function fetchProfile(clerkUserId: string, log: Logger): Promise<{ name: string | null; email: string | null } | null> {
  try {
    const user = await clerkClient.users.getUser(clerkUserId);
    return {
      name: deriveDisplayName({ firstName: user.firstName, lastName: user.lastName, username: user.username }),
      email: user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress ?? null,
    };
  } catch (err) {
    if (isNotFound(err)) {
      log.warn("Sign-in account no longer exists; no player created");
      return null;
    }
    log.warn({ err }, "Could not load the sign-in profile; using a default name");
    return { name: null, email: null };
  }
}

/**
 * Returns the league player for a signed-in user, creating them on first use.
 * The very first account becomes the Master Admin (approved, with a seat);
 * every later account starts as pending until the admin approves it.
 * Returns null when the sign-in account has been deleted, so a lingering
 * session can never re-create a player (or become the Master Admin).
 */
export async function ensurePlayer(clerkUserId: string, log: Logger): Promise<Player | null> {
  const [existing] = await db.select().from(playersTable).where(eq(playersTable.clerkUserId, clerkUserId));
  if (existing) return existing;

  const profile = await fetchProfile(clerkUserId, log);
  if (!profile) return null;
  return db.transaction(async (tx) => {
    // Serialise provisioning so exactly one account can become the admin.
    await tx.execute(sql`select pg_advisory_xact_lock(${PROVISION_LOCK})`);
    const [again] = await tx.select().from(playersTable).where(eq(playersTable.clerkUserId, clerkUserId));
    if (again) return again;

    const league = await loadLeague(tx);
    const [{ count }] = await tx.select({ count: sql<number>`count(*)::int` }).from(playersTable);
    const first = count === 0;
    const displayName = await uniqueDisplayName(tx, profile.name ?? `Player ${count + 1}`);
    const [player] = await tx
      .insert(playersTable)
      .values({
        clerkUserId,
        displayName,
        email: profile.email,
        status: first ? "approved" : "pending",
        isAdmin: first,
      })
      .returning();
    if (!player) throw new Error("Player could not be created.");
    if (first) await ensureSeat(tx, league.season.id, player.id);
    log.info({ playerId: player.id, isAdmin: first }, first ? "Master Admin created" : "Join request created");
    return player;
  });
}

export type RenameResult = { kind: "ok"; player: Player } | { kind: "invalid" } | { kind: "taken" };

export async function renamePlayer(player: Player, rawName: string): Promise<RenameResult> {
  const displayName = cleanDisplayName(rawName);
  if (!displayName) return { kind: "invalid" };
  if (await isNameTaken(db, displayName, player.id)) return { kind: "taken" };
  const [updated] = await db
    .update(playersTable)
    .set({ displayName })
    .where(eq(playersTable.id, player.id))
    .returning();
  return updated ? { kind: "ok", player: updated } : { kind: "invalid" };
}

/* ------------------------------------------------------------------ me */

export async function buildMe(player: Player) {
  const league = await loadLeague(db);
  let seat = null;
  if (player.status === "approved") {
    await ensureSeat(db, league.season.id, player.id);
    const row = await getSeat(db, league.season.id, player.id);
    if (row) {
      seat = {
        balance: row.balance,
        stats: seatStatsView(row),
        history: await recentRounds(db, league.season.id, player.id),
        pendingRound: await pendingRound(db, league.season.id, player.id),
      };
    }
  }
  return { player: playerView(player), league: leagueView(league), seat };
}

/* --------------------------------------------------------------- spins */

export type SpinOutcome =
  | { kind: "ok"; round: RoundResult; balanceAfter: number; league: LeagueState }
  | { kind: "insufficient"; balance: number };

/**
 * One league round, in a single transaction: lock the seat, debit the bet,
 * generate the complete round with the active preset's weights, credit the
 * full payout and store the round. The browser only animates the result.
 */
export async function playSpin(player: Player, input: { totalBet: number; reality: Reality }): Promise<SpinOutcome> {
  return db.transaction(async (tx) => {
    let league = await loadLeague(tx);
    let seat = await lockSeat(tx, league.season.id, player.id);
    // A new season may have started while this request waited for the lock.
    for (let attempt = 0; ; attempt++) {
      const latest = await currentSeason(tx);
      if (!latest || latest.id === league.season.id) break;
      if (attempt >= 2) throw new Error("The season changed repeatedly during a spin.");
      league = await loadLeague(tx);
      seat = await lockSeat(tx, league.season.id, player.id);
    }

    if (seat.balance < input.totalBet) return { kind: "insufficient", balance: seat.balance };

    const preset = getPayoutPreset(league.settings.presetId);
    const round = generateRound({
      rng,
      totalBet: input.totalBet,
      reality: input.reality,
      baseWeights: preset.baseWeights,
      now: Date.now(),
    });
    const next = applyRound(seat, round);
    const now = new Date();

    // Only the newest round can be "still being shown".
    await tx
      .update(roundsTable)
      .set({ presentedAt: now })
      .where(and(eq(roundsTable.playerId, player.id), isNull(roundsTable.presentedAt)));
    await tx.insert(roundsTable).values({
      id: round.id,
      seasonId: league.season.id,
      playerId: player.id,
      presetId: preset.id,
      reality: round.reality,
      totalBet: round.totalBet,
      basePayout: round.basePayout,
      bonusPayout: round.bonusPayout,
      totalPayout: round.totalPayout,
      feature: round.feature,
      scatters: round.base.scatterPositions.length,
      balanceAfter: next.balance,
      result: round,
      createdAt: now,
    });
    await tx
      .update(seasonPlayersTable)
      .set({ ...next, lastSpinAt: now })
      .where(and(eq(seasonPlayersTable.seasonId, league.season.id), eq(seasonPlayersTable.playerId, player.id)));
    // Keep only the newest rounds per player.
    await tx.execute(sql`
      delete from ${roundsTable}
      where ${roundsTable.playerId} = ${player.id}
        and ${roundsTable.seq} <= (
          select seq from ${roundsTable}
          where ${roundsTable.playerId} = ${player.id}
          order by seq desc
          offset ${ROUND_HISTORY_LIMIT} limit 1
        )`);

    return { kind: "ok", round, balanceAfter: next.balance, league };
  });
}

/** Returns false when the player has no such round. */
export async function markPresented(player: Player, roundId: string): Promise<boolean> {
  const updated = await db
    .update(roundsTable)
    .set({ presentedAt: new Date() })
    .where(and(eq(roundsTable.id, roundId), eq(roundsTable.playerId, player.id), isNull(roundsTable.presentedAt)))
    .returning({ id: roundsTable.id });
  if (updated.length > 0) return true;
  const [exists] = await db
    .select({ id: roundsTable.id })
    .from(roundsTable)
    .where(and(eq(roundsTable.id, roundId), eq(roundsTable.playerId, player.id)));
  return !!exists;
}

/* ---------------------------------------------------------- leaderboard */

export async function buildLeaderboard(viewer: Player) {
  const league = await loadLeague(db);
  const rows = await db
    .select({
      playerId: playersTable.id,
      displayName: playersTable.displayName,
      isAdmin: playersTable.isAdmin,
      balance: seasonPlayersTable.balance,
      spins: seasonPlayersTable.spins,
      biggestWin: seasonPlayersTable.biggestWin,
      bonuses: seasonPlayersTable.bonuses,
      lastSpinAt: seasonPlayersTable.lastSpinAt,
    })
    .from(seasonPlayersTable)
    .innerJoin(playersTable, eq(playersTable.id, seasonPlayersTable.playerId))
    .where(and(eq(seasonPlayersTable.seasonId, league.season.id), eq(playersTable.status, "approved")));

  const standings = rankStandings(rows).map((row) => ({ ...row, isYou: row.playerId === viewer.id }));

  let previousSeason = null;
  const [previous] = await db.select().from(seasonsTable).where(eq(seasonsTable.number, league.season.number - 1));
  if (previous) {
    const podium = await db
      .select({ displayName: playersTable.displayName, balance: seasonPlayersTable.balance })
      .from(seasonPlayersTable)
      .innerJoin(playersTable, eq(playersTable.id, seasonPlayersTable.playerId))
      .where(and(eq(seasonPlayersTable.seasonId, previous.id), gt(seasonPlayersTable.spins, 0)))
      .orderBy(desc(seasonPlayersTable.balance), desc(seasonPlayersTable.biggestWin), asc(playersTable.id))
      .limit(3);
    previousSeason = {
      seasonNumber: previous.number,
      endedAt: previous.endedAt,
      podium: podium.map((entry, index) => ({ place: index + 1, ...entry })),
    };
  }

  return { league: leagueView(league), standings, previousSeason };
}

/* ---------------------------------------------------------------- admin */

const STATUS_ORDER = sql`case ${playersTable.status} when 'pending' then 0 when 'approved' then 1 else 2 end`;

async function adminPlayers(playerId?: number) {
  const league = await loadLeague(db);
  const query = db
    .select({
      id: playersTable.id,
      displayName: playersTable.displayName,
      email: playersTable.email,
      status: playersTable.status,
      isAdmin: playersTable.isAdmin,
      createdAt: playersTable.createdAt,
      balance: seasonPlayersTable.balance,
      spins: seasonPlayersTable.spins,
    })
    .from(playersTable)
    .leftJoin(
      seasonPlayersTable,
      and(eq(seasonPlayersTable.playerId, playersTable.id), eq(seasonPlayersTable.seasonId, league.season.id)),
    );
  return playerId === undefined
    ? query.orderBy(STATUS_ORDER, asc(playersTable.createdAt))
    : query.where(eq(playersTable.id, playerId));
}

export async function listAdminPlayers() {
  return adminPlayers();
}

export type StatusChange =
  | { kind: "ok"; player: Awaited<ReturnType<typeof adminPlayers>>[number] }
  | { kind: "self" }
  | { kind: "missing" };

export async function setPlayerStatus(admin: Player, playerId: number, status: Exclude<PlayerStatus, "pending">): Promise<StatusChange> {
  if (playerId === admin.id) return { kind: "self" };
  const [updated] = await db
    .update(playersTable)
    .set({ status })
    .where(eq(playersTable.id, playerId))
    .returning();
  if (!updated) return { kind: "missing" };
  if (status === "approved") {
    const league = await loadLeague(db);
    await ensureSeat(db, league.season.id, updated.id);
  }
  const [row] = await adminPlayers(updated.id);
  return row ? { kind: "ok", player: row } : { kind: "missing" };
}

export async function setPayoutPreset(presetId: PayoutPresetId) {
  const league = await loadLeague(db);
  if (league.settings.presetId !== presetId) {
    await db
      .update(leagueSettingsTable)
      .set({ presetId, presetChangedAt: new Date() })
      .where(eq(leagueSettingsTable.id, 1));
  }
  return leagueView(await loadLeague(db));
}

/**
 * Ends the current season and starts the next: every approved player gets a
 * fresh seat with the starting balance. Waits for spins that are in progress.
 */
export async function startNewSeason() {
  const league = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${SEASON_LOCK})`);
    const current = await loadLeague(tx);
    // Wait for in-flight spins of the ending season, and hold them off until we commit.
    await tx
      .select({ playerId: seasonPlayersTable.playerId })
      .from(seasonPlayersTable)
      .where(eq(seasonPlayersTable.seasonId, current.season.id))
      .for("update");

    const now = new Date();
    await tx.update(seasonsTable).set({ endedAt: now }).where(eq(seasonsTable.id, current.season.id));
    const [season] = await tx
      .insert(seasonsTable)
      .values({ number: current.season.number + 1, startedAt: now })
      .returning();
    if (!season) throw new Error("The new season could not be created.");

    const approved = await tx.select({ id: playersTable.id }).from(playersTable).where(eq(playersTable.status, "approved"));
    if (approved.length > 0) {
      await tx
        .insert(seasonPlayersTable)
        .values(approved.map((p) => ({ seasonId: season.id, playerId: p.id, balance: STARTING_BALANCE, joinedAt: now })))
        .onConflictDoNothing();
    }
    // Interrupted rounds from the old season no longer need explaining.
    await tx.update(roundsTable).set({ presentedAt: now }).where(isNull(roundsTable.presentedAt));
    return { season, settings: current.settings };
  });
  return leagueView(league);
}
