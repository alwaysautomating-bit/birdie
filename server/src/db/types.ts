// ── Enum types ────────────────────────────────────────────────

export type Platform             = 'tiktok_shop' | 'amazon' | 'shopify';
export type ListingSource        = 'perplexity' | 'manual' | 'scraper';
export type BrandStatusDb        = 'generic' | 'branded';
export type ExtractionConfidenceDb = 'high' | 'medium' | 'low';
export type BaeVerdict           = 'strong_comparable' | 'borderline_spec' | 'spec_scent_alert';
export type FeedbackRating       = 'accurate' | 'partially_accurate' | 'inaccurate';

// ── Row types (what Supabase returns on SELECT) ───────────────

export interface RawListing {
  id:           string;
  platform:     Platform;
  title:        string;
  description:  string | null;
  bullets:      string[];
  price:        number | null;
  url:          string | null;
  category:     string;
  collected_at: string;
  source:       ListingSource;
}

export interface ExtractedListing {
  id:                    string;
  raw_listing_id:        string;
  product_type:          string;
  size_inches:           number | null;
  power_source:          string | null;
  bundle_contents:       string[];
  mount_type:            string | null;
  color_temp_modes:      string | null;
  brand_name:            string | null;
  brand_status:          BrandStatusDb;
  ambiguous_fields:      string[];
  extraction_confidence: ExtractionConfidenceDb;
  extraction_notes:      string | null;
  extracted_at:          string;
  model_used:            string;
}

export interface BaeScore {
  id:                   string;
  extracted_listing_id: string;
  trust_score:          number;
  ambiguity_density:    number;
  contradiction_count:  number;
  signal_weights:       Record<string, number>;
  verdict:              BaeVerdict;
  verdict_rationale:    string;
  scored_at:            string;
}

export interface HumanFeedback {
  id:                   string;
  extracted_listing_id: string;
  rating:               FeedbackRating;
  field_corrections:    Record<string, unknown>;
  notes:                string | null;
  submitted_at:         string;
}

// ── Insert types — nullable/defaulted fields are optional ─────

export interface RawListingInsert {
  platform:     Platform;
  title:        string;
  source:       ListingSource;
  description?: string | null;
  bullets?:     string[];
  price?:       number | null;
  url?:         string | null;
  category?:    string;
  collected_at?: string;
}

export interface ExtractedListingInsert {
  raw_listing_id:        string;
  product_type:          string;
  brand_status:          BrandStatusDb;
  extraction_confidence: ExtractionConfidenceDb;
  model_used:            string;
  size_inches?:          number | null;
  power_source?:         string | null;
  bundle_contents?:      string[];
  mount_type?:           string | null;
  color_temp_modes?:     string | null;
  brand_name?:           string | null;
  ambiguous_fields?:     string[];
  extraction_notes?:     string | null;
  extracted_at?:         string;
}

export interface BaeScoreInsert {
  extracted_listing_id: string;
  trust_score:          number;
  ambiguity_density:    number;
  verdict:              BaeVerdict;
  verdict_rationale:    string;
  signal_weights:       Record<string, number>;
  contradiction_count?: number;
  scored_at?:           string;
}

export interface HumanFeedbackInsert {
  extracted_listing_id: string;
  rating:               FeedbackRating;
  field_corrections?:   Record<string, unknown>;
  notes?:               string | null;
  submitted_at?:        string;
}

// ── Update types ──────────────────────────────────────────────

export type RawListingUpdate       = Partial<RawListingInsert>;
export type ExtractedListingUpdate = Partial<ExtractedListingInsert>;
export type BaeScoreUpdate         = Partial<BaeScoreInsert>;
export type HumanFeedbackUpdate    = Partial<HumanFeedbackInsert>;

// ── Database type — must satisfy Supabase's GenericSchema ─────
// Requires: Tables (with Relationships), Views, Functions,
// Enums, CompositeTypes — or from() table lookups collapse to never.

export type Database = {
  public: {
    Tables: {
      raw_listings: {
        Row:           RawListing;
        Insert:        RawListingInsert;
        Update:        RawListingUpdate;
        Relationships: [];
      };
      extracted_listings: {
        Row:           ExtractedListing;
        Insert:        ExtractedListingInsert;
        Update:        ExtractedListingUpdate;
        Relationships: [];
      };
      bae_scores: {
        Row:           BaeScore;
        Insert:        BaeScoreInsert;
        Update:        BaeScoreUpdate;
        Relationships: [];
      };
      human_feedback: {
        Row:           HumanFeedback;
        Insert:        HumanFeedbackInsert;
        Update:        HumanFeedbackUpdate;
        Relationships: [];
      };
    };
    Views:          Record<string, never>;
    Functions:      Record<string, never>;
    CompositeTypes: Record<string, never>;
    Enums: {
      platform_type:              Platform;
      listing_source:             ListingSource;
      brand_status_type:          BrandStatusDb;
      extraction_confidence_type: ExtractionConfidenceDb;
      bae_verdict_type:           BaeVerdict;
      feedback_rating_type:       FeedbackRating;
    };
  };
};
