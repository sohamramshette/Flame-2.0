import express from "express";
import healthRoutes from "./routes/health.routes.js";
import apiFindRoutes from "./routes/find.routes.js";
import apiInspectRoutes from "./routes/inspect.routes.js";
import apiOpenRoutes from "./routes/open.routes.js";
import findRouter from "./routes/find.js";
import inspectRouter from "./routes/inspect.js";
import openRouter from "./routes/open.js";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler.js";

export function createApp({
  findHandler = findRouter,
  inspectHandler = inspectRouter,
  openHandler = openRouter
} = {}) {
  const app = express();

  app.use(express.json({ limit: "64kb" }));

  // Official agent-search/1 root endpoints
  app.use("/find", findHandler);
  app.use("/inspect", inspectHandler);
  app.use("/open", openHandler);

  // Phase 1 frontend health & placeholder routes
  app.use("/api/health", healthRoutes);
  app.use("/api/find", apiFindRoutes);
  app.use("/api/inspect", apiInspectRoutes);
  app.use("/api/open", apiOpenRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
