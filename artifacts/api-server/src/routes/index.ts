import { Router, type IRouter } from "express";
import healthRouter from "./health";
import meRouter from "./me";
import leagueRouter from "./league";
import adminRouter from "./admin";

const router: IRouter = Router();

router.use(healthRouter);
router.use(meRouter);
router.use(leagueRouter);
router.use(adminRouter);

export default router;
