import express from "express";
import cors from "cors";
import extractRouter  from "./routes/extract.js";
import feedbackRouter from "./routes/feedback.js";

const app = express();

app.use(cors());
app.use(express.json());

// ── Health check ──────────────────────────────────────────────
app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "birdie-server" });
});

// ── Routes ────────────────────────────────────────────────────
app.use("/api", extractRouter);
app.use("/api", feedbackRouter);

// ── Global error handler ──────────────────────────────────────
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error("[birdie] unhandled error:", err);
    res.status(500).json({ error: "internal_server_error" });
  }
);

export default app;
