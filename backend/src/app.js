import express from "express";
import cors from "cors";
import { ZodError } from "zod";
import findRouter from "./routes/find.js";
import inspectRouter from "./routes/inspect.js";
import openRouter from "./routes/open.js";
import { AppError } from "./utils/errors.js";

export function createApp() {
  const app = express();
  const allowedOrigins = new Set([
    process.env.FRONTEND_URL || "http://localhost:5173",
    "http://127.0.0.1:5173"
  ]);

  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new AppError("This origin is not allowed.", 403, "CORS_ORIGIN_DENIED"));
    }
  }));
  app.use(express.json({ limit: "64kb" }));
  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/find", findRouter);
  app.use("/inspect", inspectRouter);
  app.use("/open", openRouter);

  app.use((_req, _res, next) => {
    next(new AppError("The requested endpoint does not exist.", 404, "NOT_FOUND"));
  });

  app.use((error, _req, res, _next) => {
    if (error instanceof ZodError) {
      res.status(400).json({
        error: {
          code: "INVALID_REQUEST",
          message: "Request validation failed.",
          details: error.issues.map(({ path, message }) => ({ path: path.join("."), message }))
        }
      });
      return;
    }

    const appError = error instanceof AppError
      ? error
      : error.type === "entity.parse.failed"
        ? new AppError("Request body must contain valid JSON.", 400, "INVALID_JSON")
        : error.type === "entity.too.large"
          ? new AppError("Request body exceeds the 64 KB limit.", 413, "REQUEST_TOO_LARGE")
          : new AppError("An unexpected server error occurred.");
    if (
      !(error instanceof AppError) &&
      error.type !== "entity.parse.failed" &&
      error.type !== "entity.too.large"
    ) {
      console.error(error);
    }
    res.status(appError.statusCode).json({
      error: { code: appError.code, message: appError.message }
    });
  });

  return app;
}
