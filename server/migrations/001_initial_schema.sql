-- ============================================================
-- Birdie — Migration 001: Initial Schema
-- ============================================================

-- ── Enums ────────────────────────────────────────────────────

CREATE TYPE platform_type AS ENUM (
  'tiktok_shop',
  'amazon',
  'shopify'
);

CREATE TYPE listing_source AS ENUM (
  'perplexity',
  'manual',
  'scraper'
);

CREATE TYPE brand_status_type AS ENUM (
  'generic',
  'branded'
);

CREATE TYPE extraction_confidence_type AS ENUM (
  'high',
  'medium',
  'low'
);

CREATE TYPE bae_verdict_type AS ENUM (
  'strong_comparable',
  'borderline_spec',
  'spec_scent_alert'
);

CREATE TYPE feedback_rating_type AS ENUM (
  'accurate',
  'partially_accurate',
  'inaccurate'
);

-- ── Table: raw_listings ───────────────────────────────────────
-- Raw data as collected. No extraction has run yet.

CREATE TABLE raw_listings (
  id           UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  platform     platform_type  NOT NULL,
  title        TEXT           NOT NULL,
  description  TEXT,
  bullets      JSONB          NOT NULL DEFAULT '[]',
  price        NUMERIC,
  url          TEXT,
  category     TEXT           NOT NULL DEFAULT 'ring_lights',
  collected_at TIMESTAMPTZ    NOT NULL DEFAULT now(),
  source       listing_source NOT NULL
);

-- ── Table: extracted_listings ─────────────────────────────────
-- Structured attributes produced by the extraction service.

CREATE TABLE extracted_listings (
  id                    UUID                       PRIMARY KEY DEFAULT gen_random_uuid(),
  raw_listing_id        UUID                       NOT NULL
                          REFERENCES raw_listings(id) ON DELETE CASCADE,
  product_type          TEXT                       NOT NULL,
  size_inches           NUMERIC,
  power_source          TEXT,
  bundle_contents       JSONB                      NOT NULL DEFAULT '[]',
  mount_type            TEXT,
  color_temp_modes      TEXT,
  brand_name            TEXT,
  brand_status          brand_status_type          NOT NULL,
  ambiguous_fields      JSONB                      NOT NULL DEFAULT '[]',
  extraction_confidence extraction_confidence_type NOT NULL,
  extraction_notes      TEXT,
  extracted_at          TIMESTAMPTZ                NOT NULL DEFAULT now(),
  model_used            TEXT                       NOT NULL
);

-- ── Table: bae_scores ─────────────────────────────────────────
-- Bayesian trust scores computed from extracted attributes.

CREATE TABLE bae_scores (
  id                   UUID             PRIMARY KEY DEFAULT gen_random_uuid(),
  extracted_listing_id UUID             NOT NULL
                         REFERENCES extracted_listings(id) ON DELETE CASCADE,
  trust_score          NUMERIC          NOT NULL
                         CHECK (trust_score >= 0 AND trust_score <= 100),
  ambiguity_density    NUMERIC          NOT NULL,
  contradiction_count  INTEGER          NOT NULL DEFAULT 0,
  signal_weights       JSONB            NOT NULL DEFAULT '{}',
  verdict              bae_verdict_type NOT NULL,
  verdict_rationale    TEXT             NOT NULL,
  scored_at            TIMESTAMPTZ      NOT NULL DEFAULT now()
);

-- ── Table: human_feedback ─────────────────────────────────────
-- Operator corrections and field-level audit trail.

CREATE TABLE human_feedback (
  id                   UUID                 PRIMARY KEY DEFAULT gen_random_uuid(),
  extracted_listing_id UUID                 NOT NULL
                         REFERENCES extracted_listings(id) ON DELETE CASCADE,
  rating               feedback_rating_type NOT NULL,
  field_corrections    JSONB                NOT NULL DEFAULT '{}',
  notes                TEXT,
  submitted_at         TIMESTAMPTZ          NOT NULL DEFAULT now()
);

-- ── Indexes ───────────────────────────────────────────────────
-- Required by spec
CREATE INDEX idx_raw_listings_platform         ON raw_listings(platform);
CREATE INDEX idx_raw_listings_category         ON raw_listings(category);
CREATE INDEX idx_extracted_confidence          ON extracted_listings(extraction_confidence);
CREATE INDEX idx_bae_trust_score               ON bae_scores(trust_score);

-- FK indexes for join performance (not in spec, but essential)
CREATE INDEX idx_extracted_raw_listing_id      ON extracted_listings(raw_listing_id);
CREATE INDEX idx_bae_extracted_listing_id      ON bae_scores(extracted_listing_id);
CREATE INDEX idx_feedback_extracted_listing_id ON human_feedback(extracted_listing_id);

-- ── Row Level Security ────────────────────────────────────────
-- Backend uses service_role key which bypasses RLS automatically.
-- Policies below cover future authenticated client access.

ALTER TABLE raw_listings       ENABLE ROW LEVEL SECURITY;
ALTER TABLE extracted_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE bae_scores         ENABLE ROW LEVEL SECURITY;
ALTER TABLE human_feedback     ENABLE ROW LEVEL SECURITY;

-- Read access for authenticated users (all four tables)
CREATE POLICY "authenticated_read_raw_listings"
  ON raw_listings FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "authenticated_read_extracted_listings"
  ON extracted_listings FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "authenticated_read_bae_scores"
  ON bae_scores FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "authenticated_read_human_feedback"
  ON human_feedback FOR SELECT
  TO authenticated
  USING (true);

-- Sellers submit their own feedback corrections
CREATE POLICY "authenticated_insert_human_feedback"
  ON human_feedback FOR INSERT
  TO authenticated
  WITH CHECK (true);
