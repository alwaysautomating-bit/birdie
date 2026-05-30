import "dotenv/config";
import { extractRingLight } from "../extraction/extractor.js";
import type { RingLightExtraction } from "../extraction/types.js";

interface Assertion {
  description: string;
  check: (result: RingLightExtraction) => boolean;
}

interface Fixture {
  name: string;
  label: string;
  input: { title: string };
  assertions: Assertion[];
}

const fixtures: Fixture[] = [
  {
    name: "FIXTURE 1",
    label: "CLEAN",
    input: {
      title:
        'Neewer 10" Ring Light Kit with 61" Tripod Stand, Phone Holder, USB Powered, 3 Color Modes',
    },
    assertions: [
      {
        description: "extraction_confidence === 'high'",
        check: (r) => r.extraction_confidence === "high",
      },
      {
        description: "ambiguous_fields is empty",
        check: (r) => r.ambiguous_fields.length === 0,
      },
      {
        description: "bundle_contents has exactly 3 items",
        check: (r) => r.bundle_contents.length === 3,
      },
      {
        description: "brand_status === 'branded'",
        check: (r) => r.brand_status === "branded",
      },
      {
        description: "size_inches === 10",
        check: (r) => r.size_inches === 10,
      },
    ],
  },
  {
    name: "FIXTURE 2",
    label: "MESSY",
    input: {
      title:
        "Ring Light with Stand TikTok YouTube Video Lighting Kit Selfie Circle Light",
    },
    assertions: [
      {
        description: "extraction_confidence === 'low'",
        check: (r) => r.extraction_confidence === "low",
      },
      {
        description: "size_inches === null",
        check: (r) => r.size_inches === null,
      },
      {
        description: "'mount_type' is in ambiguous_fields",
        check: (r) => r.ambiguous_fields.includes("mount_type"),
      },
    ],
  },
  {
    name: "FIXTURE 3",
    label: "DECEPTIVE",
    input: {
      title:
        "18 inch Professional Studio Ring Light Set 3200K-5500K Dimmable with 6ft Heavy Duty Stand Option",
    },
    assertions: [
      {
        description: "extraction_confidence === 'medium'",
        check: (r) => r.extraction_confidence === "medium",
      },
      {
        description: "'bundle_contents' is in ambiguous_fields",
        check: (r) => r.ambiguous_fields.includes("bundle_contents"),
      },
      {
        description: "'mount_type' is in ambiguous_fields",
        check: (r) => r.ambiguous_fields.includes("mount_type"),
      },
    ],
  },
];

const PASS = "✓";
const FAIL = "✗";
const DIVIDER = "─".repeat(60);

async function runFixtures(): Promise<void> {
  console.log("\n🐦  Birdie — Extraction Service Fixture Tests\n");
  console.log("=".repeat(60));

  let totalPass = 0;
  let totalFail = 0;

  for (const fixture of fixtures) {
    console.log(`\n${fixture.name} — ${fixture.label}`);
    console.log(`Title: "${fixture.input.title}"\n`);

    let result: RingLightExtraction;

    try {
      result = await extractRingLight(fixture.input);
    } catch (err) {
      console.log(`  ${FAIL}  EXTRACTION ERROR: ${String(err)}\n`);
      totalFail += fixture.assertions.length;
      continue;
    }

    console.log("Extracted:");
    console.log(JSON.stringify(result, null, 2));

    console.log("\nAssertions:");
    for (const assertion of fixture.assertions) {
      const passed = assertion.check(result);
      const icon = passed ? PASS : FAIL;
      console.log(`  ${icon}  ${assertion.description}`);
      if (passed) totalPass++;
      else totalFail++;
    }

    console.log(`\n${DIVIDER}`);
  }

  const total = totalPass + totalFail;
  console.log(`\nResults: ${totalPass}/${total} passed`);

  if (totalFail === 0) {
    console.log(
      "\n🐦  All fixtures passed. Extraction service is ready.\n"
    );
    process.exit(0);
  } else {
    console.log(
      `\n⚠️  ${totalFail} assertion(s) failed. Review extraction prompt.\n`
    );
    process.exit(1);
  }
}

runFixtures().catch((err: unknown) => {
  console.error("\nFatal error:", err);
  process.exit(1);
});
