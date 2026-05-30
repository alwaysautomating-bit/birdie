export interface ExtractionInput {
  title: string;
  description?: string;
  bullets?: string[];
}

export type BrandStatus = "generic" | "branded";
export type ExtractionConfidence = "high" | "medium" | "low";
export type MountType = "tripod" | "desk_clamp" | "wall_mount" | "floor_stand";

export interface RingLightExtraction {
  product_type: string;
  size_inches: number | null;
  power_source: string | null;
  bundle_contents: string[];
  mount_type: MountType | null;
  color_temp_modes: string | null;
  brand_name: string | null;
  brand_status: BrandStatus;
  ambiguous_fields: string[];
  extraction_confidence: ExtractionConfidence;
  extraction_notes: string;
}
