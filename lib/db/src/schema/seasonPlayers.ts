import { bigint, integer, jsonb, pgTable, primaryKey, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { playersTable } from "./players";
import { seasonsTable } from "./seasons";

/**
 * A player's seat in one season: their demo-credit balance and running
 * statistics. Spins lock this row (SELECT ... FOR UPDATE), so a balance can
 * never be debited or credited twice.
 */
export const seasonPlayersTable = pgTable(
  "season_players",
  {
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasonsTable.id, { onDelete: "cascade" }),
    playerId: integer("player_id")
      .notNull()
      .references(() => playersTable.id, { onDelete: "cascade" }),
    balance: bigint("balance", { mode: "number" }).notNull(),
    spins: integer("spins").notNull().default(0),
    wagered: bigint("wagered", { mode: "number" }).notNull().default(0),
    returned: bigint("returned", { mode: "number" }).notNull().default(0),
    winningRounds: integer("winning_rounds").notNull().default(0),
    biggestWin: integer("biggest_win").notNull().default(0),
    bonuses: integer("bonuses").notNull().default(0),
    featureCounts: jsonb("feature_counts").$type<Record<string, number>>().notNull().default({}),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    lastSpinAt: timestamp("last_spin_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.seasonId, table.playerId] })],
);

export const insertSeasonPlayerSchema = createInsertSchema(seasonPlayersTable);
export type InsertSeasonPlayer = z.infer<typeof insertSeasonPlayerSchema>;
export type SeasonPlayer = typeof seasonPlayersTable.$inferSelect;
