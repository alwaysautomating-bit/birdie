import { Router, type Request, type Response } from "express";
import { extractRingLight } from "../extraction/extractor.js";
import { persistExtraction } from "../lib/persist.js";
import type { RingLightExtraction } from "../extraction/types.js";
import type { Platform, ListingSource } from "../db/types.js";

const router = Router();

const MODEL_USED = "gpt-4o-mini";

const VALID_PLATFORMS  = new Set<Platform>(["tiktok_shop", "amazon", "shopify"]);
const VALID_SOURCES    = new Set<ListingSource>(["perplexity", "manual", "scraper"]);

// ── Request shape ─────────────────────────────────────────────

interface ExtractBody {
  title:        string;
  description?: string;
  bullets?:     string[];
  price?:       number | string | null;
  platform?:    string;
  url?:         string | null;
  category?:    string;
  source?:      string;
}

// ── POST /api/extract ─────────────────────────────────────────

router.post("/extract", async (req: Request, res: Response) => {
  const body = req.body as ExtractBody;

  if (!body.title || typeof body.title !== "string" || !body.title.trim()) {
    res.status(400).json({ error: "validation_error", message: "title is required" });
    return;
  }

  // ── 2. Call OpenAI extraction ─────────────────────────────
  let extraction: RingLightExtraction;
  try {
    extraction = await extractRingLight({
      title:       body.title,
      description: body.description,
      bullets:     Array.isArray(body.bullets) ? body.bullets : [],
    });
  } catch (err) {
    res.status(502).json({
      error:   "extraction_failed",
      message: err instanceof Error ? err.message : String(err),
    });
    return;
  }

  // ── 3. Defensive normalization ────────────────────────────
  const normalizedPrice =
    typeof body.price === "number"
      ? body.price
      : body.price != null
      ? Number(body.price) || null
      : null;

  extraction.bundle_contents  = Array.isArray(extraction.bundle_contents)  ? extraction.bundle_contents  : [];
  extraction.ambiguous_fields = Array.isArray(extraction.ambiguous_fields)  ? extraction.ambiguous_fields : [];

  const platform: Platform   = VALID_PLATFORMS.has(body.platform as Platform)
    ? (body.platform as Platform) : "tiktok_shop";
  const source: ListingSource = VALID_SOURCES.has(body.source as ListingSource)
    ? (body.source as ListingSource) : "manual";

  // ── 4. Persist to Supabase ────────────────────────────────
  let persistResult: Awaited<ReturnType<typeof persistExtraction>>;
  try {
    persistResult = await persistExtraction(
      {
        platform,
        title:       body.title.trim(),
        description: body.description ?? null,
        bullets:     Array.isArray(body.bullets) ? body.bullets : [],
        price:       normalizedPrice,
        url:         body.url ?? null,
        category:    body.category ?? "ring_lights",
        source,
      },
      extraction,
      MODEL_USED
    );
  } catch (err) {
    res.status(500).json({
      error:   "persist_failed",
      message: err instanceof Error ? err.message : String(err),
    });
    return;
  }

  // ── 5. Return full result ─────────────────────────────────
  res.json({
    ...extraction,
    raw_listing_id:       persistResult.rawId,
    extracted_listing_id: persistResult.extractedId,
    bae_score_id:         persistResult.baeId,
    bae:                  persistResult.bae,
    model_used:           MODEL_USED,
  });
});

export default router;
