import type { RingLightExtraction } from "../extraction/types.js";
import type { BaeVerdict } from "../db/types.js";

// ── Output shape ──────────────────────────────────────────────

export interface BaeResult {
  trust_score:          number;               // 0–100
  ambiguity_density:    number;               // 0.0–1.0
  contradiction_count:  number;
  signal_weights:       Record<string, number>; // raw signal values 0.0–1.0
  verdict:              BaeVerdict;
  verdict_rationale:    string;
}

// ── Signal definitions ────────────────────────────────────────
// Each entry: how much of the total score it can contribute (must sum to 1.0)

const SIGNAL_WEIGHTS: Record<string, number> = {
  size_present:      0.25,
  brand_known:       0.15,
  bundle_documented: 0.20,
  mount_specified:   0.15,
  power_specified:   0.10,
  low_ambiguity:     0.15,
};

// ── Scorer ────────────────────────────────────────────────────

export function scoreListing(e: RingLightExtraction): BaeResult {
  // Raw signal values (0.0–1.0)
  const signals: Record<string, number> = {
    size_present:      e.size_inches  != null ? 1.0 : 0.0,
    brand_known:       e.brand_status === "branded" ? 1.0 : 0.4,
    bundle_documented: Math.min(e.bundle_contents.length / 2, 1.0),
    mount_specified:   e.mount_type   != null ? 1.0 : 0.0,
    power_specified:   e.power_source != null ? 1.0 : 0.0,
    low_ambiguity:     Math.max(0, 1.0 - e.ambiguous_fields.length * 0.35),
  };

  // Weighted raw score (0.0–1.0)
  let raw = 0;
  for (const [key, weight] of Object.entries(SIGNAL_WEIGHTS)) {
    raw += (signals[key] ?? 0) * weight;
  }

  // Confidence modifier — extraction certainty scales the final score
  const confMod =
    e.extraction_confidence === "high"   ? 1.00 :
    e.extraction_confidence === "medium" ? 0.82 :
                                           0.60;

  const trust_score = Math.min(100, Math.round(raw * confMod * 100));

  const totalSignals       = Object.keys(signals).length;
  const ambiguity_density  = parseFloat(
    (e.ambiguous_fields.length / totalSignals).toFixed(4)
  );

  const verdict: BaeVerdict =
    trust_score >= 70 ? "strong_comparable" :
    trust_score >= 40 ? "borderline_spec"   :
                        "spec_scent_alert";

  return {
    trust_score,
    ambiguity_density,
    contradiction_count: 0,
    signal_weights:      signals,
    verdict,
    verdict_rationale:   buildRationale(e, signals, trust_score, verdict),
  };
}

// ── Rationale builder ─────────────────────────────────────────

function buildRationale(
  e:       RingLightExtraction,
  signals: Record<string, number>,
  score:   number,
  verdict: BaeVerdict
): string {
  const strengths: string[] = [];
  const concerns:  string[] = [];

  if (signals.size_present === 1)
    strengths.push(`size confirmed (${e.size_inches}")`);
  else
    concerns.push("size not specified");

  if (signals.brand_known === 1)
    strengths.push(`branded product (${e.brand_name ?? "known brand"})`);
  else
    concerns.push("generic or unknown brand");

  if (e.bundle_contents.length >= 2)
    strengths.push(`${e.bundle_contents.length}-item bundle documented`);
  else if (e.bundle_contents.length === 1)
    concerns.push("only 1 bundle item found — may be incomplete");
  else
    concerns.push("bundle contents undocumented");

  if (signals.mount_specified === 1)
    strengths.push(`mount type known (${e.mount_type!.replace(/_/g, " ")})`);
  else
    concerns.push("mount type unspecified");

  if (e.ambiguous_fields.length > 0)
    concerns.push(
      `${e.ambiguous_fields.length} ambiguous field(s): ${e.ambiguous_fields.join(", ")}`
    );

  const verdictLabel =
    verdict === "strong_comparable" ? "Strong comparable" :
    verdict === "borderline_spec"   ? "Borderline spec"   :
                                      "Spec scent — verify manually";

  const parts = [`${verdictLabel} (${score}/100).`];
  if (strengths.length) parts.push("Strengths: " + strengths.join("; ") + ".");
  if (concerns.length)  parts.push("Concerns: "  + concerns.join("; ")  + ".");
  return parts.join(" ");
}
