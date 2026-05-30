import { Router, type Request, type Response } from "express";
import { getDb } from "../db/client.js";
import type { FeedbackRating, HumanFeedback } from "../db/types.js";

const router = Router();

const VALID_RATINGS = new Set<FeedbackRating>([
  "accurate",
  "partially_accurate",
  "inaccurate",
]);

// ── Request shape ─────────────────────────────────────────────

interface FeedbackBody {
  extracted_listing_id?: unknown;
  rating?:               unknown;
  field_corrections?:    unknown;
  notes?:                unknown;
}

// ── POST /api/feedback ────────────────────────────────────────

router.post("/feedback", async (req: Request, res: Response) => {
  const body = req.body as FeedbackBody;

  // ── Validate required fields ──────────────────────────────
  if (
    typeof body.extracted_listing_id !== "string" ||
    !body.extracted_listing_id.trim()
  ) {
    res.status(400).json({
      error:   "validation_error",
      message: "extracted_listing_id is required (string)",
    });
    return;
  }

  if (!VALID_RATINGS.has(body.rating as FeedbackRating)) {
    res.status(400).json({
      error:   "validation_error",
      message: `rating must be one of: ${[...VALID_RATINGS].join(", ")}`,
    });
    return;
  }

  // ── Normalize optional fields ─────────────────────────────
  const field_corrections: Record<string, unknown> =
    body.field_corrections !== null &&
    typeof body.field_corrections === "object" &&
    !Array.isArray(body.field_corrections)
      ? (body.field_corrections as Record<string, unknown>)
      : {};

  const notes: string | null =
    typeof body.notes === "string" ? body.notes : null;

  // ── Insert ────────────────────────────────────────────────
  const db = getDb();

  const { data, error } = await db
    .from("human_feedback")
    .insert({
      extracted_listing_id: body.extracted_listing_id.trim(),
      rating:               body.rating as FeedbackRating,
      field_corrections,
      notes,
    })
    .select()
    .single();

  if (error) {
    // FK violation — extracted_listing_id not found
    if (error.code === "23503") {
      res.status(404).json({
        error:   "not_found",
        message: `extracted_listing_id not found: ${body.extracted_listing_id}`,
      });
      return;
    }

    res.status(500).json({
      error:   "persist_failed",
      message: error.message,
    });
    return;
  }

  res.status(201).json(data as HumanFeedback);
});

export default router;
