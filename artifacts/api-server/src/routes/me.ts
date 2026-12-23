import { Router, type IRouter } from "express";
import { GetMeResponse, UpdateMeBody, UpdateMeResponse } from "@workspace/api-zod";
import { buildMe, renamePlayer } from "../lib/league/service";
import { playerView } from "../lib/league/store";
import { currentPlayer, requirePlayer } from "../middlewares/player";

const router: IRouter = Router();

router.get("/me", requirePlayer, async (req, res): Promise<void> => {
  const me = await buildMe(currentPlayer(req));
  res.json(GetMeResponse.parse(me));
});

router.patch("/me", requirePlayer, async (req, res): Promise<void> => {
  const parsed = UpdateMeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Names must be 1–24 characters." });
    return;
  }
  const result = await renamePlayer(currentPlayer(req), parsed.data.displayName);
  if (result.kind === "invalid") {
    res.status(400).json({ error: "Names must be 1–24 characters." });
    return;
  }
  if (result.kind === "taken") {
    res.status(409).json({ error: "Another player already uses that name." });
    return;
  }
  res.json(UpdateMeResponse.parse(playerView(result.player)));
});

export default router;
