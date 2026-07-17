import { Router } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import feedRouter from "./feed";
import postsRouter from "./posts";
import battlesRouter from "./battles";
import commentsRouter from "./comments";
import savesRouter from "./saves";
import challengesRouter from "./challenges";
import profileRouter from "./profile";

const router = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(feedRouter);
router.use(postsRouter);
router.use(battlesRouter);
router.use(commentsRouter);
router.use(savesRouter);
router.use(challengesRouter);
router.use(profileRouter);

export default router;
