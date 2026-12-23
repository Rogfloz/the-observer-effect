import { sql } from "drizzle-orm";
import { check, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * League-wide settings: a single row (id = 1). `presetId` is the payout preset
 * chosen by the Master Admin; it applies from the next spin.
 */
export const leagueSettingsTable = pgTable(
  "league_settings",
  {
    id: integer("id").primaryKey().default(1),
    presetId: text("preset_id").notNull().default("balanced"),
    presetChangedAt: timestamp("preset_changed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check("league_settings_single_row", sql`${table.id} = 1`)],
);

export type LeagueSettings = typeof leagueSettingsTable.$inferSelect;
