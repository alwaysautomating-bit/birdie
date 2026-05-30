import OpenAI from "openai";
import { RING_LIGHT_SYSTEM_PROMPT } from "./prompt.js";
import type {
  ExtractionInput,
  RingLightExtraction,
  BrandStatus,
  ExtractionConfidence,
  MountType,
} from "./types.js";

const VALID_MOUNT_TYPES = new Set(["tripod", "desk_clamp", "wall_mount", "floor_stand"]);

// OpenAI structured output schema — strict mode requires all fields in `required`
// and nullable fields expressed as anyOf with null
const EXTRACTION_SCHEMA = {
  name: "ring_light_extraction",
  strict: true,
  schema: {
    type: "object",
    properties: {
      product_type: { type: "string" },
      size_inches: { anyOf: [{ type: "number" }, { type: "null" }] },
      power_source: { anyOf: [{ type: "string" }, { type: "null" }] },
      bundle_contents: { type: "array", items: { type: "string" } },
      mount_type: { anyOf: [{ type: "string" }, { type: "null" }] },
      color_temp_modes: { anyOf: [{ type: "string" }, { type: "null" }] },
      brand_name: { anyOf: [{ type: "string" }, { type: "null" }] },
      brand_status: { type: "string", enum: ["generic", "branded"] },
      ambiguous_fields: { type: "array", items: { type: "string" } },
      extraction_confidence: { type: "string", enum: ["high", "medium", "low"] },
      extraction_notes: { type: "string" },
    },
    required: [
      "product_type",
      "size_inches",
      "power_source",
      "bundle_contents",
      "mount_type",
      "color_temp_modes",
      "brand_name",
      "brand_status",
      "ambiguous_fields",
      "extraction_confidence",
      "extraction_notes",
    ],
    additionalProperties: false,
  },
} as const;

const client = new OpenAI();

export async function extractRingLight(
  input: ExtractionInput
): Promise<RingLightExtraction> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is not set");
  }

  const response = await client.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: RING_LIGHT_SYSTEM_PROMPT },
      { role: "user", content: buildListingText(input) },
    ],
    response_format: {
      type: "json_schema",
      json_schema: EXTRACTION_SCHEMA,
    },
  });

  const content = response.choices[0].message.content;
  if (!content) throw new Error("Empty response from OpenAI");

  const raw = JSON.parse(content) as Record<string, unknown>;
  return normalize(raw);
}

function buildListingText(input: ExtractionInput): string {
  const parts = [`Title: ${input.title}`];
  if (input.description) parts.push(`Description: ${input.description}`);
  if (input.bullets?.length) {
    parts.push(`Bullets:\n${input.bullets.map((b) => `- ${b}`).join("\n")}`);
  }
  return parts.join("\n");
}

function normalize(raw: Record<string, unknown>): RingLightExtraction {
  const brandStatus: BrandStatus =
    raw.brand_status === "branded" ? "branded" : "generic";

  const conf = raw.extraction_confidence;
  const confidence: ExtractionConfidence =
    conf === "high" || conf === "medium" || conf === "low" ? conf : "low";

  const rawMount = raw.mount_type;
  const mountType: MountType | null =
    typeof rawMount === "string" && VALID_MOUNT_TYPES.has(rawMount)
      ? (rawMount as MountType)
      : null;

  return {
    product_type:
      typeof raw.product_type === "string" ? raw.product_type : "ring_light",
    size_inches: typeof raw.size_inches === "number" ? raw.size_inches : null,
    power_source:
      typeof raw.power_source === "string" ? raw.power_source : null,
    bundle_contents: Array.isArray(raw.bundle_contents)
      ? (raw.bundle_contents as string[]).filter((x) => typeof x === "string")
      : [],
    mount_type: mountType,
    color_temp_modes:
      typeof raw.color_temp_modes === "string" ? raw.color_temp_modes : null,
    brand_name: typeof raw.brand_name === "string" ? raw.brand_name : null,
    brand_status: brandStatus,
    ambiguous_fields: Array.isArray(raw.ambiguous_fields)
      ? (raw.ambiguous_fields as string[]).filter((x) => typeof x === "string")
      : [],
    extraction_confidence: confidence,
    extraction_notes:
      typeof raw.extraction_notes === "string" ? raw.extraction_notes : "",
  };
}
