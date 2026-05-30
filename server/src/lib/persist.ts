import { getDb } from "../db/client.js";
import type { Platform, ListingSource, RawListing, ExtractedListing, BaeScore } from "../db/types.js";
import type { RingLightExtraction } from "../extraction/types.js";
import { scoreListing, type BaeResult } from "../bae/scorer.js";

// ── Input / output shapes ─────────────────────────────────────

export interface RawInput {
  platform:     Platform;
  title:        string;
  description?: string | null;
  bullets?:     string[];
  price?:       number | string | null;
  url?:         string | null;
  category?:    string;
  source:       ListingSource;
}

export interface PersistResult {
  rawId:       string;
  extractedId: string;
  baeId:       string;
  bae:         BaeResult;
}

// ── Normalizers ───────────────────────────────────────────────

function normalizePrice(raw: number | string | null | undefined): number | null {
  if (raw == null) return null;
  if (typeof raw === "number") return raw;
  const n = Number(raw);
  return isNaN(n) ? null : n;
}

function normalizeStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return (v as unknown[]).filter((x): x is string => typeof x === "string");
}

// ── Main function ─────────────────────────────────────────────

export async function persistExtraction(
  raw: RawInput,
  extraction: RingLightExtraction,
  modelUsed: string
): Promise<PersistResult> {
  const db = getDb();

  // ── Step 1: raw_listings ──────────────────────────────────
  const { data: rawData, error: rawErr } = await db
    .from("raw_listings")
    .insert({
      platform:    raw.platform,
      title:       raw.title,
      description: raw.description ?? null,
      bullets:     normalizeStringArray(raw.bullets),
      price:       normalizePrice(raw.price),
      url:         raw.url ?? null,
      category:    raw.category ?? "ring_lights",
      source:      raw.source,
    })
    .select("id")
    .single();

  if (rawErr || !rawData) {
    throw new Error(
      `persist failed at raw_listings: ${rawErr?.message ?? "no row returned"}`
    );
  }

  const rawRow = rawData as Pick<RawListing, "id">;

  // ── Step 2: extracted_listings ────────────────────────────
  const { data: extData, error: extErr } = await db
    .from("extracted_listings")
    .insert({
      raw_listing_id:        rawRow.id,
      product_type:          extraction.product_type,
      size_inches:           extraction.size_inches,
      power_source:          extraction.power_source,
      bundle_contents:       normalizeStringArray(extraction.bundle_contents),
      mount_type:            extraction.mount_type,
      color_temp_modes:      extraction.color_temp_modes,
      brand_name:            extraction.brand_name,
      brand_status:          extraction.brand_status,
      ambiguous_fields:      normalizeStringArray(extraction.ambiguous_fields),
      extraction_confidence: extraction.extraction_confidence,
      extraction_notes:      extraction.extraction_notes ?? null,
      model_used:            modelUsed,
    })
    .select("id")
    .single();

  if (extErr || !extData) {
    throw new Error(
      `persist failed at extracted_listings: ${extErr?.message ?? "no row returned"}`
    );
  }

  const extRow = extData as Pick<ExtractedListing, "id">;

  // ── Step 3: bae_scores ────────────────────────────────────
  const baeResult = scoreListing(extraction);

  const { data: baeData, error: baeErr } = await db
    .from("bae_scores")
    .insert({
      extracted_listing_id: extRow.id,
      trust_score:          baeResult.trust_score,
      ambiguity_density:    baeResult.ambiguity_density,
      contradiction_count:  baeResult.contradiction_count,
      signal_weights:       baeResult.signal_weights,
      verdict:              baeResult.verdict,
      verdict_rationale:    baeResult.verdict_rationale,
    })
    .select("id")
    .single();

  if (baeErr || !baeData) {
    throw new Error(
      `persist failed at bae_scores: ${baeErr?.message ?? "no row returned"}`
    );
  }

  const baeRow = baeData as Pick<BaeScore, "id">;

  return {
    rawId:       rawRow.id,
    extractedId: extRow.id,
    baeId:       baeRow.id,
    bae:         baeResult,
  };
}
