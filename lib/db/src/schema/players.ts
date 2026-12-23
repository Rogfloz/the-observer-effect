import { sql } from "drizzle-orm";
import { boolean, pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * Friends-league members. One row per Clerk user, created the first time the
 * user calls the API. The first account ever created becomes the Master Admin
 * (approved); everyone after that starts as pending until the admin approves.
 */
export const PLAYER_STATUSES = ["pending", "approved", "removed"] as const;
export type PlayerStatus = (typeof PLAYER_STATUSES)[number];

export const playersTable = pgTable(
  "players",
  {
    id: serial("id").primaryKey(),
    clerkUserId: text("clerk_user_id").notNull().unique(),
    displayName: text("display_name").notNull(),
    /** Shown to the Master Admin only, so they can recognise join requests. */
    email: text("email"),
    status: text("status", { enum: PLAYER_STATUSES }).notNull(),
    isAdmin: boolean("is_admin").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    // At most one Master Admin.
    uniqueIndex("players_single_admin").on(table.isAdmin).where(sql`${table.isAdmin}`),
  ],
);

export const insertPlayerSchema = createInsertSchema(playersTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertPlayer = z.infer<typeof insertPlayerSchema>;
export type Player = typeof playersTable.$inferSelect;
