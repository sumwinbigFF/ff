import express, { type Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { sessionMiddleware } from "./middlewares/session";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        // Strip query string AND redact secret-bearing path segments
        // (e.g. invite tokens) so they never appear in request logs.
        const path = req.url?.split("?")[0] ?? "";
        const safeUrl = path.replace(
          /^(\/api\/invites\/)[^/]+(\/.*)?$/,
          (_match: string, prefix: string, rest: string | undefined) =>
            `${prefix}[REDACTED]${rest ?? ""}`,
        );
        return {
          id: req.id,
          method: req.method,
          url: safeUrl,
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors({ origin: true, credentials: true }));
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", sessionMiddleware, router);

export default app;
