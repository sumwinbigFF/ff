import { Router, type IRouter } from "express";
import healthRouter from "./health";
import usersRouter from "./users";
import sourceLinksRouter from "./sourceLinks";
import challengesRouter from "./challenges";
import submissionsRouter from "./submissions";
import votesRouter from "./votes";
import invitesRouter from "./invites";
import surveysRouter from "./surveys";
import referralsRouter from "./referrals";
import offersRouter from "./offers";
import feedRouter from "./feed";
import blurbsRouter from "./blurbs";
import vibePlansRouter from "./vibePlans";
import eventsRouter from "./events";
import stripeRouter from "./stripe";
import claimRouter from "./claim";

const router: IRouter = Router();

router.use(healthRouter);
router.use(usersRouter);
router.use(sourceLinksRouter);
router.use(challengesRouter);
router.use(submissionsRouter);
router.use(votesRouter);
router.use(invitesRouter);
router.use(surveysRouter);
router.use(referralsRouter);
router.use(offersRouter);
router.use(feedRouter);
router.use(blurbsRouter);
router.use(vibePlansRouter);
router.use(eventsRouter);
router.use(stripeRouter);
router.use(claimRouter);

export default router;
