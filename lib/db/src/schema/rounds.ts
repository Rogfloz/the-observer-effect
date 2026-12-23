import { sql } from "drizzle-orm";
import { bigint, bigserial, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { playersTable } from "./players";
import { seasonsTable } from "./seasons";

/**
 * League rounds. The complete round (base board and every bonus board) is
 * generated on the server and stored before the player sees anything; the
 * browser only animates it. `presentedAt` is set once the browser has shown
 * the round, so an interrupted round can be explained after a reload.
 */
export const roundsTable = pgTable(
  "rounds",
  {
    /** The engine's 128-bit round id. */
    id: text("id").primaryKey(),
    /** Insertion order (rounds of one player are serialised by the seat lock). */
    seq: bigserial("seq", { mode: "number" }).notNull(),
    seasonId: integer("season_id")
      .notNull()
      .references(() => seasonsTable.id, { onDelete: "cascade" }),
    playerId: integer("player_id")
      .notNull()
      .references(() => playersTable.id, { onDelete: "cascade" }),
    presetId: text("preset_id").notNull(),
    reality: text("reality").notNull(),
    totalBet: integer("total_bet").notNull(),
    basePayout: integer("base_payout").notNull(),
    bonusPayout: integer("bonus_payout").notNull(),
    totalPayout: integer("total_payout").notNull(),
    feature: text("feature"),
    scatters: integer("scatters").notNull(),
    balanceAfter: bigint("balance_after", { mode: "number" }).notNull(),
    /** The complete RoundResult from @workspace/game-engine. */
    result: jsonb("result").$type<unknown>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    presentedAt: timestamp("presented_at", { withTimezone: true }),
  },
  (table) => [
    index("rounds_player_seq").on(table.playerId, table.seq),
    index("rounds_unpresented").on(table.playerId).where(sql`${table.presentedAt} is null`),
  ],
);

export const insertRoundSchema = createInsertSchema(roundsTable).omit({ seq: true, createdAt: true });
export type InsertRound = z.infer<typeof insertRoundSchema>;
export type Round = typeof roundsTable.$inferSelect;
