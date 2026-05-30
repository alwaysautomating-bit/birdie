import "dotenv/config";
import { getDb } from "../db/client.js";
import type { RawListing, ExtractedListing } from "../db/types.js";

const PASS = "✓";
const FAIL = "✗";
const DIVIDER = "─".repeat(60);

async function testConnection(): Promise<void> {
  console.log("\n🐦  Birdie — Database Connection Test\n");
  console.log("=".repeat(60));

  const db = getDb();
  let rawId: string | null = null;
  let extractedId: string | null = null;
  let passed = 0;
  let failed = 0;

  function check(label: string, ok: boolean, detail?: string) {
    if (ok) { console.log(`  ${PASS}  ${label}`); passed++; }
    else    { console.log(`  ${FAIL}  ${label}${detail ? ` — ${detail}` : ""}`); failed++; }
  }

  // ── 1. Insert into raw_listings ───────────────────────────
  console.log("\nraw_listings");
  const { data: rawData, error: rawErr } = await db
    .from("raw_listings")
    .insert({
      platform:    "tiktok_shop",
      title:       "[BIRDIE TEST] Neewer 10in Ring Light Kit",
      description: null,
      bullets:     [],
      price:       29.99,
      url:         null,
      category:    "ring_lights",
      source:      "manual",
    })
    .select()
    .single();

  const raw = rawData as RawListing | null;
  check("insert row", !rawErr && !!raw, rawErr?.message);
  if (raw) {
    rawId = raw.id;
    check("id is uuid",              typeof raw.id === "string" && raw.id.length === 36);
    check("platform is tiktok_shop", raw.platform === "tiktok_shop");
    check("price is 29.99",          Number(raw.price) === 29.99);
    check("bullets default is []",   Array.isArray(raw.bullets) && raw.bullets.length === 0);
    check("collected_at is set",     !!raw.collected_at);
  }

  // ── 2. Insert into extracted_listings ─────────────────────
  console.log(`\n${DIVIDER}\nextracted_listings`);
  if (rawId) {
    const { data: extData, error: extErr } = await db
      .from("extracted_listings")
      .insert({
        raw_listing_id:        rawId,
        product_type:          "ring_light",
        size_inches:           10,
        power_source:          "USB",
        bundle_contents:       ["10 inch ring light", "61 inch tripod stand", "phone holder"],
        mount_type:            "tripod",
        color_temp_modes:      "3",
        brand_name:            "Neewer",
        brand_status:          "branded",
        ambiguous_fields:      [],
        extraction_confidence: "high",
        extraction_notes:      "Clean fixture — connection test only.",
        model_used:            "gpt-4o-mini",
      })
      .select()
      .single();

    const ext = extData as ExtractedListing | null;
    check("insert row",                    !extErr && !!ext, extErr?.message);
    if (ext) {
      extractedId = ext.id;
      check("FK raw_listing_id matches",   ext.raw_listing_id === rawId);
      check("bundle_contents has 3 items", Array.isArray(ext.bundle_contents) && ext.bundle_contents.length === 3);
      check("confidence is high",          ext.extraction_confidence === "high");
    }
  } else {
    console.log("  —  skipped (raw insert failed)");
  }

  // ── 3. Cascade delete ─────────────────────────────────────
  console.log(`\n${DIVIDER}\ncascade delete`);
  if (rawId) {
    const { error: delErr } = await db
      .from("raw_listings")
      .delete()
      .eq("id", rawId);

    check("delete raw listing", !delErr, delErr?.message);

    if (extractedId) {
      const { data: gone } = await db
        .from("extracted_listings")
        .select("id")
        .eq("id", extractedId)
        .maybeSingle();

      check("extracted_listing cascade-deleted", gone === null);
    }
  }

  // ── Summary ───────────────────────────────────────────────
  console.log(`\n${"=".repeat(60)}`);
  console.log(`\nResults: ${passed}/${passed + failed} passed`);

  if (failed === 0) {
    console.log("\n🐦  Database connection verified. Schema is live.\n");
    process.exit(0);
  } else {
    console.log("\n⚠️  Some checks failed. Review output above.\n");
    process.exit(1);
  }
}

testConnection().catch((err: unknown) => {
  console.error("\nFatal error:", err);
  process.exit(1);
});
