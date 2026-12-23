import { Router, type IRouter } from "express";
import {
  CreateSpinBody,
  CreateSpinResponse,
  GetLeaderboardResponse,
  MarkRoundPresentedParams,
} from "@workspace/api-zod";
import { isValidBet } from "@workspace/game-engine";
import { buildLeaderboard, markPresented, playSpin } from "../lib/league/service";
import { leagueView } from "../lib/league/store";
import { currentPlayer, requireApproved, requirePlayer } from "../middlewares/player";

const router: IRouter = Router();

router.get("/league/leaderboard", requirePlayer, requireApproved, async (req, res): Promise<void> => {
  const leaderboard = await buildLeaderboard(currentPlayer(req));
  res.json(GetLeaderboardResponse.parse(leaderboard));
});

router.post("/league/spins", requirePlayer, requireApproved, async (req, res): Promise<void> => {
  const parsed = CreateSpinBody.safeParse(req.body);
  if (!parsed.success || !isValidBet(parsed.data.totalBet)) {
    res.status(400).json({ error: "Choose a bet of 10, 20, 50 or 100 and a reality." });
    return;
  }
  const outcome = await playSpin(currentPlayer(req), parsed.data);
  if (outcome.kind === "insufficient") {
    res.status(409).json({ error: "Not enough credits for this bet." });
    return;
  }
  res.status(201).json(
    CreateSpinResponse.parse({
      round: outcome.round,
      balanceAfter: outcome.balanceAfter,
      league: leagueView(outcome.league),
    }),
  );
});

router.post("/league/rounds/:roundId/presented", requirePlayer, async (req, res): Promise<void> => {
  const params = MarkRoundPresentedParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: "Invalid round id." });
    return;
  }
  const found = await markPresented(currentPlayer(req), params.data.roundId);
  if (!found) {
    res.status(404).json({ error: "No such round." });
    return;
  }
  res.sendStatus(204);
});

export default router;
