import express, { type Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import { clerkMiddleware } from "@clerk/express";
import router from "./routes";
import { logger } from "./lib/logger";
import { sessionMiddleware } from "./middlewares/session";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
} from "./middlewares/clerkProxyMiddleware";
import { stripeWebhookHandler } from "./routes/stripe";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        const path = req.url?.split("?")[0] ?? "";
        const safeUrl = path.replace(
          /^(\/api\/invites\/)[^/]+(\/.*)?$/,
          (_match: string, prefix: string, rest: string | undefined) =>
            `${prefix}[REDACTED]${rest ?? ""}`,
        );
        return { id: req.id, method: req.method, url: safeUrl };
      },
      res(res) { return { statusCode: res.statusCode }; },
    },
  }),
);

// Clerk Frontend API proxy — production only, must be before body parsers
// because the proxy streams the raw request bytes.
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());

// Stripe webhook needs the raw body for HMAC signature verification, so
// it MUST come before express.json(). Mounted as a single endpoint so
// it bypasses the cookie/session middleware entirely (Stripe doesn't
// send our cookie).
app.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhookHandler,
);

app.use(cors({ origin: true, credentials: true }));
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Mount Clerk so getAuth(req) works inside protected routes (claim).
// Falls through silently when no session — guests still get the ff_uid
// flow via sessionMiddleware below.
app.use(clerkMiddleware());

app.use("/api", sessionMiddleware, router);

export default app;
