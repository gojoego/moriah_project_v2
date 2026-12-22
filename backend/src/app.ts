import * as Sentry from "@sentry/node";
import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import authRoutes from "./routes/auth/";
import me from "./routes/users";
import posts from "./routes/posts";
import admin from "./routes/admin";
import resource from "./routes/resource/";
import chat from "./routes/chat";
import feedback from "./routes/feedback";
import { requestIdMiddleware } from "./middleware/requestId";
import { isDatabaseReady } from "./db";
import { requestLogger } from "./middleware/requestLogger";

const allowedOrigins =  new Set([
  "http://localhost:3000",
  "https://moriah-project-web.vercel.app",
  "https://moriahproject.org",
  "https://www.moriahproject.org",
  "https://themoriahproject.org",
  "https://www.themoriahproject.org",
  process.env.FRONTEND_URL,
].filter((origin): origin is string => Boolean(origin)));

const postsLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100
});

const app = express();

app.set("trust proxy", 1);

app.use(requestIdMiddleware);
app.use(requestLogger);

app.get("/health", (_req, res) => {
    res.status(200).json({
        status: "ok", 
        timeStamp: new Date().toISOString(),
    });
});

app.get("/ready", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    const ready = await isDatabaseReady();
    return res.status(ready ? 200 : 503).json({ status: ready ? "ready" : "unavailable" });
});

app.disable("x-powered-by");
app.use(helmet());
app.use(
    cors({
        origin(origin, callback) {
            if (!origin) return callback(null, true);

            if (allowedOrigins.has(origin)) return callback(null, true);

            const error = new Error("CORS not allowed")
            return callback(error);
        }
    })
);
app.use(express.json());

app.use("/api/auth", authRoutes);

app.use("/api/users", me);

app.use("/api/posts", postsLimiter, posts);

app.use("/api/admin", admin);

app.use("/api/resource", resource);

app.use("/api/chat", chat);
app.use("/api/feedback", feedback);

app.use((_req, res) => {
    res.status(404).json({
        error: "Not found",
    });
});

app.use(
    (
        error: Error & { type?: string },
        _req: express.Request,
        res: express.Response, 
        next: express.NextFunction
    ) => {
        if (res.headersSent) return next(new Error("Backend request failed"));

        if (error.type === "entity.parse.failed") {
            return res.status(400).json({ error: "Malformed JSON" });
        }
        if (error.type === "entity.too.large") {
            return res.status(413).json({ error: "Request body too large" });
        }

        if (error.message === "CORS not allowed") {
            return res.status(403).json({
                error: "Forbidden: CORS policy does not allow this origin",
            });
        }

        console.error("Unhandled application request error", res.locals.requestId);
        Sentry.captureException(new Error("Backend request failed"));

        return res.status(500).json({
            error: "Internal server error",
        });
    }
);

export default app;