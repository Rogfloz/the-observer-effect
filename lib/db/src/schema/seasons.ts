import { integer, pgTable, serial, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * League seasons. The season with the highest number is the current one; a new
 * season gives every approved player a fresh starting balance.
 */
export const seasonsTable = pgTable("seasons", {
  id: serial("id").primaryKey(),
  number: integer("number").notNull().unique(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  /** Set when the next season starts. */
  endedAt: timestamp("ended_at", { withTimezone: true }),
});

export const insertSeasonSchema = createInsertSchema(seasonsTable).omit({ id: true, startedAt: true });
export type InsertSeason = z.infer<typeof insertSeasonSchema>;
export type Season = typeof seasonsTable.$inferSelect;
