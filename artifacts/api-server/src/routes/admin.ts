import { Router, type IRouter } from "express";
import {
  ListPlayersResponse,
  SetPayoutPresetBody,
  SetPayoutPresetResponse,
  StartSeasonResponse,
  UpdatePlayerStatusBody,
  UpdatePlayerStatusParams,
  UpdatePlayerStatusResponse,
} from "@workspace/api-zod";
import { listAdminPlayers, setPayoutPreset, setPlayerStatus, startNewSeason } from "../lib/league/service";
import { currentPlayer, requireAdmin, requirePlayer } from "../middlewares/player";

const router: IRouter = Router();

router.use("/admin", requirePlayer, requireAdmin);

router.get("/admin/players", async (_req, res): Promise<void> => {
  res.json(ListPlayersResponse.parse(await listAdminPlayers()));
});

router.patch("/admin/players/:playerId", async (req, res): Promise<void> => {
  const params = UpdatePlayerStatusParams.safeParse(req.params);
  const body = UpdatePlayerStatusBody.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: "Choose approved or removed." });
    return;
  }
  const admin = currentPlayer(req);
  const result = await setPlayerStatus(admin, params.data.playerId, body.data.status);
  if (result.kind === "self") {
    res.status(400).json({ error: "The Master Admin cannot change their own status." });
    return;
  }
  if (result.kind === "missing") {
    res.status(404).json({ error: "No such player." });
    return;
  }
  req.log.info({ adminId: admin.id, playerId: params.data.playerId, status: body.data.status }, "Player status changed");
  res.json(UpdatePlayerStatusResponse.parse(result.player));
});

router.put("/admin/payout-preset", async (req, res): Promise<void> => {
  const body = SetPayoutPresetBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: "Choose tight, balanced or generous." });
    return;
  }
  const league = await setPayoutPreset(body.data.presetId);
  req.log.info({ adminId: currentPlayer(req).id, presetId: body.data.presetId }, "Payout preset changed");
  res.json(SetPayoutPresetResponse.parse(league));
});

router.post("/admin/seasons", async (req, res): Promise<void> => {
  const league = await startNewSeason();
  req.log.info({ adminId: currentPlayer(req).id, seasonNumber: league.seasonNumber }, "New season started");
  res.status(201).json(StartSeasonResponse.parse(league));
});

export default router;
