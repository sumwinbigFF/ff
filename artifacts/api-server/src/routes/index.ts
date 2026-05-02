import { Router, type IRouter } from "express";
import healthRouter from "./health";
import usersRouter from "./users";
import sourceLinksRouter from "./sourceLinks";
import challengesRouter from "./challenges";
import submissionsRouter from "./submissions";
import votesRouter from "./votes";
import invitesRouter from "./invites";
import surveysRouter from "./surveys";

const router: IRouter = Router();

router.use(healthRouter);
router.use(usersRouter);
router.use(sourceLinksRouter);
router.use(challengesRouter);
router.use(submissionsRouter);
router.use(votesRouter);
router.use(invitesRouter);
router.use(surveysRouter);

export default router;
