import type { NextFunction, Request, Response } from "express";
import { getAuth } from "@clerk/express";
import type { Player } from "@workspace/db";
import { ensurePlayer } from "../lib/league/service";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** The signed-in league player (set by requirePlayer). */
      player?: Player;
    }
  }
}

/** 401 unless signed in; loads (or creates) the league player. */
export async function requirePlayer(req: Request, res: Response, next: NextFunction): Promise<void> {
  const { userId } = getAuth(req);
  if (!userId) {
    res.status(401).json({ error: "Sign in to use the friends league." });
    return;
  }
  const player = await ensurePlayer(userId, req.log);
  if (!player) {
    res.status(401).json({ error: "Sign in to use the friends league." });
    return;
  }
  req.player = player;
  next();
}

/** 403 unless the Master Admin has approved this player. */
export function requireApproved(req: Request, res: Response, next: NextFunction): void {
  const status = req.player?.status;
  if (status !== "approved") {
    res.status(403).json({
      error: status === "pending" ? "Your join request is waiting for the Master Admin." : "You are not in the league right now.",
    });
    return;
  }
  next();
}

/** 403 unless this player is the Master Admin. */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.player?.isAdmin) {
    res.status(403).json({ error: "Only the Master Admin can do that." });
    return;
  }
  next();
}

export function currentPlayer(req: Request): Player {
  if (!req.player) throw new Error("requirePlayer must run before this handler.");
  return req.player;
}
