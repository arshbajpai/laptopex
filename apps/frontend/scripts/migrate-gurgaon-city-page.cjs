/**
 * Migrate /second-hand-laptop-in-gurgaon/ to City Template 5 (Gurgaon Style).
 *
 * Two-phase by design — nothing is written without an explicit flag:
 *
 *   node scripts/migrate-gurgaon-city-page.cjs            # backup + dry-run diff
 *   node scripts/migrate-gurgaon-city-page.cjs --apply    # write, then verify
 *   node scripts/migrate-gurgaon-city-page.cjs --restore <backup.json>
 *
 * The dry run always writes a full backup of the current document first, so the
 * restore path exists before any write is possible.
 *
 * What changes on the row:
 *   templateId                 -> city_5
 *   templateKey                -> city-gurgaon-lp
 *   happyCustomersPriorityCity -> Gurgaon   (NOT Gurugram — 98 customer photos
 *                                 are tagged Gurgaon, zero are Gurugram)
 *   seo.metaTitle/Description  -> the approved copy
 *   seo.canonical / seo.index  -> self-canonical with trailing slash, indexable
 *   datasets                   -> trending + 3-year warranty only. The 1-year
 *                                 dataset is dropped: this template does not
 *                                 render it, and leaving the key present made
 *                                 the schema builder emit an ItemList for
 *                                 products that are nowhere on the page.
 *   faq                        -> the approved 15 FAQs
 *   content                    -> the full resolved page content, materialised so
 *                                 every field is populated and editable in admin
 *
 * Side effect worth knowing: the old row rendered `city-sales-v1`, which draws
 * the 116-link city directory from CityChannelPartnersSection. The new template
 * never renders that component, so the whole directory disappears with the
 * template swap — there is no separate deletion step.
 *
 * The slug is never touched: /second-hand-laptop-in-gurgaon/ carries 539 clicks
 * and 33,125 impressions of history.
 */

const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const mongoose = require("mongoose");

const SLUG = "second-hand-laptop-in-gurgaon";
const APP_DIR = path.resolve(__dirname, "..");
const BACKUP_DIR = path.join(APP_DIR, "tmp", "gurgaon-migration");
const CONTENT_FILE = path.join(APP_DIR, "config", "gurgaon-page-content.js");

const APPLY = process.argv.includes("--apply");
const RESTORE_INDEX = process.argv.indexOf("--restore");
const RESTORE_FILE = RESTORE_INDEX !== -1 ? process.argv[RESTORE_INDEX + 1] : null;

/* ------------------------------- env + db -------------------------------- */

function readEnv() {
  const envPath = path.join(APP_DIR, ".env.local");
  const raw = fs.readFileSync(envPath, "utf8");
  const match = raw.match(/^MONGODB_URI=(.*)$/m);
  if (!match) {
    throw new Error("MONGODB_URI not found in .env.local");
  }
  const dbMatch = raw.match(/^MONGODB_DB=(.*)$/m);
  return { uri: match[1].trim(), db: (dbMatch ? dbMatch[1].trim() : "") || "laptopex" };
}

async function connect() {
  const { uri, db } = readEnv();
  // Same options lib/mongodb.js uses; family:4 matters for the Atlas seed list.
  await mongoose.connect(uri, {
    dbName: db,
    serverSelectionTimeoutMS: 20000,
    connectTimeoutMS: 20000,
    family: 4,
  });
  return mongoose.connection.collection("citypages");
}

/* ------------------------------ page content ------------------------------ */
/**
 * Load the page content from the app's own config, so this script can never
 * drift from what the template actually renders.
 *
 * All three config modules are dependency-free ESM (gbp-listings imports
 * nothing; ncr-lp-content imports gbp-listings; gurgaon-page-content imports
 * ncr-lp-content). They are copied to a temp dir as .mjs with the "@/" alias
 * rewritten to a relative path and imported natively — no build tooling, no
 * extra dependency. If any file ever gains another alias import this throws
 * instead of silently producing partial data.
 */
async function loadResolvedContent() {
  const files = {
    "gbp-listings.mjs": path.join(APP_DIR, "config", "gbp-listings.js"),
    "ncr-lp-content.mjs": path.join(APP_DIR, "config", "ncr-lp-content.js"),
    "gurgaon-page-content.mjs": CONTENT_FILE,
  };
  const tmpDir = fs.mkdtempSync(path.join(require("os").tmpdir(), "gurgaon-cfg-"));

  try {
    for (const [name, source] of Object.entries(files)) {
      let code = fs.readFileSync(source, "utf8");
      code = code
        .replace(/(["'])@\/config\/ncr-lp-content\1/g, '"./ncr-lp-content.mjs"')
        .replace(/(["'])@\/config\/gbp-listings\1/g, '"./gbp-listings.mjs"');

      const stragglers = code.match(/from\s+["']@\/[^"']+["']/g);
      if (stragglers) {
        throw new Error(
          `${path.basename(source)} now imports ${stragglers.join(", ")}, which this script ` +
            "cannot resolve. Extend the alias rewrite in loadResolvedContent().",
        );
      }
      fs.writeFileSync(path.join(tmpDir, name), code, "utf8");
    }

    const entry = pathToFileURL(path.join(tmpDir, "gurgaon-page-content.mjs")).href;
    const mod = await import(entry);
    const content = mod.resolveGurgaonPageContent(`/${SLUG}`);
    if (!content) {
      throw new Error("resolveGurgaonPageContent returned null");
    }
    return content;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// Strip the keys the CityPage row owns at model level or that are derived at
// render time — storing them in `content` would create two sources of truth.
const DERIVED_KEYS = new Set([
  "faqs",
  // Never materialise the rating. It is refreshed daily from the Places API into
  // the `gbpratings` collection and resolved at render time. Freezing the
  // resolved string into content.hero.ratingText is precisely what made the old
  // hardcoded value impossible to update without a DB write.
  "heroRatingText",
  "happyCustomersPriorityCity",
  "canonicalPath",
  "schemaPageUrl",
  "metaTitle",
  "metaDescription",
  "schema",
  "emitSchema",
  "cityKey",
  "routeSlug",
]);

function buildUpdate(resolved) {
  const content = {};
  for (const [key, value] of Object.entries(resolved)) {
    if (!DERIVED_KEYS.has(key)) {
      content[key] = value;
    }
  }

  return {
    templateId: "city_5",
    templateKey: "city-gurgaon-lp",
    cityName: "Gurgaon",
    status: "public",
    happyCustomersPriorityCity: "Gurgaon",
    datasets: {
      trending: resolved.trending.slug,
      premiumThreeYear: resolved.premium.slug,
      // premiumOneYear deliberately absent — see the header comment.
    },
    faq: resolved.faqs
      .filter((item) => item.question && item.answer)
      .map((item) => ({ question: item.question, answer: item.answer })),
    content,
    seo: {
      metaTitle: resolved.metaTitle,
      metaDescription: resolved.metaDescription,
      ogTitle: resolved.metaTitle,
      ogDescription: resolved.metaDescription,
      // TODO(og-image): Part 14, item 6 — awaiting a Gurgaon-tagged photo. Blank
      // falls back to the sitewide default, which is correct-but-generic. Never
      // point this at a Bangalore or Noida asset.
      ogImage: "",
      canonical: `https://www.laptopex.com/${SLUG}/`,
      index: true,
    },
  };
}

/* --------------------------------- diff ---------------------------------- */

function short(value, max = 90) {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (text === undefined) return "(undefined)";
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function printDiff(before, after) {
  const rows = [
    ["templateId", before.templateId, after.templateId],
    ["templateKey", before.templateKey, after.templateKey],
    ["cityName", before.cityName, after.cityName],
    ["status", before.status, after.status],
    ["happyCustomersPriorityCity", before.happyCustomersPriorityCity, after.happyCustomersPriorityCity],
    ["seo.metaTitle", before.seo?.metaTitle, after.seo.metaTitle],
    ["seo.metaDescription", before.seo?.metaDescription, after.seo.metaDescription],
    ["seo.canonical", before.seo?.canonical, after.seo.canonical],
    ["seo.index", before.seo?.index, after.seo.index],
    ["datasets.trending", before.datasets?.trending, after.datasets.trending],
    ["datasets.premiumThreeYear", before.datasets?.premiumThreeYear, after.datasets.premiumThreeYear],
    ["datasets.premiumOneYear", before.datasets?.premiumOneYear, after.datasets.premiumOneYear],
    ["faq (count)", (before.faq || []).length, after.faq.length],
    ["content (top-level keys)", Object.keys(before.content || {}).length, Object.keys(after.content).length],
    ["sections (legacy, unused by template)", (before.sections || []).length, (before.sections || []).length],
    ["slug (UNCHANGED)", before.slug, before.slug],
  ];

  console.log(`\n${"=".repeat(78)}\nPROPOSED CHANGES\n${"=".repeat(78)}`);
  for (const [field, from, to] of rows) {
    const same = JSON.stringify(from) === JSON.stringify(to);
    console.log(`\n  ${field}`);
    console.log(`    before : ${short(from)}`);
    console.log(`    after  : ${short(to)}${same ? "   (unchanged)" : ""}`);
  }

  console.log(`\n  content keys being written:`);
  console.log(`    ${Object.keys(after.content).sort().join(", ")}`);

  const beforeKeys = Object.keys(before.content || {});
  const afterKeys = new Set(Object.keys(after.content));
  const dropped = beforeKeys.filter((key) => !afterKeys.has(key));
  if (dropped.length > 0) {
    console.log(`\n  content keys being DROPPED (legacy city-sales-v1 fields):`);
    console.log(`    ${dropped.sort().join(", ")}`);
  }

  console.log(`\n  FAQ questions (${after.faq.length}):`);
  after.faq.forEach((item, i) => console.log(`    ${String(i + 1).padStart(2)}. ${item.question}`));
}

/* --------------------------------- main ---------------------------------- */

async function main() {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const col = await connect();

  if (RESTORE_FILE) {
    const backup = JSON.parse(fs.readFileSync(RESTORE_FILE, "utf8"));
    const { _id, ...rest } = backup;
    const result = await col.replaceOne({ slug: SLUG }, rest);
    console.log(
      `RESTORED from ${RESTORE_FILE} — matched ${result.matchedCount}, modified ${result.modifiedCount}`,
    );
    await mongoose.disconnect();
    return;
  }

  const before = await col.findOne({ slug: SLUG });
  if (!before) {
    console.error(`\nNo CityPage row with slug "${SLUG}".`);
    console.error("Nothing was changed. Check the slug in the admin City Pages list.");
    await mongoose.disconnect();
    process.exit(1);
  }

  // Always back up before anything else, so --apply can never run without one.
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = path.join(BACKUP_DIR, `gurgaon-citypage-${stamp}.json`);
  fs.writeFileSync(backupPath, JSON.stringify(before, null, 2), "utf8");
  const backupBytes = fs.statSync(backupPath).size;
  console.log(`\nBackup written: ${backupPath}`);
  console.log(`Backup size:    ${backupBytes} bytes`);
  console.log(`Restore with:   node scripts/migrate-gurgaon-city-page.cjs --restore "${backupPath}"`);

  const resolved = await loadResolvedContent();

  // The price floor must never reach the DB as a placeholder.
  if (!resolved.metaDescription || resolved.metaDescription.includes("TODO(")) {
    console.error("\nREFUSING TO WRITE: a TODO sentinel reached the meta description.");
    console.error("Resolve PRICE_FLOOR in config/gurgaon-page-content.js first.");
    await mongoose.disconnect();
    process.exit(1);
  }

  const update = buildUpdate(resolved);
  printDiff(before, update);

  // The inspection list renders for review but is NOT signed off. It is allowed
  // into the DB — the section has to be visible to be reviewed — but the write
  // says so out loud, and qa-city-page.cjs still fails.
  if (/TODO\(inspection-verify\)/.test(fs.readFileSync(CONTENT_FILE, "utf8"))) {
    console.log(`\n${"-".repeat(78)}`);
    console.log("NOTE: the inspection list is the UNVERIFIED draft.");
    console.log("  Do not request indexing until the technical team signs off.");
    console.log("  No count is published anywhere — keep it that way until then.");
    console.log("-".repeat(78));
  }

  const withAnswers = resolved.faqs.filter((item) => item.question && item.answer).length;
  if (withAnswers < 15) {
    console.warn(`\nWARNING: ${withAnswers} of 15 FAQs have answers.`);
    console.warn("Unanswered questions are dropped, not written blank — but the page");
    console.warn("ships with fewer than the 15 the brief specifies.");
  }

  if (!APPLY) {
    console.log(`\n${"=".repeat(78)}`);
    console.log("DRY RUN — nothing was written.");
    console.log("Re-run with --apply to write these changes.");
    console.log("=".repeat(78));
    await mongoose.disconnect();
    return;
  }

  const result = await col.updateOne({ slug: SLUG }, { $set: update });
  console.log(`\nAPPLIED — matched ${result.matchedCount}, modified ${result.modifiedCount}`);

  const after = await col.findOne({ slug: SLUG });
  const contentJson = JSON.stringify(after.content || {});
  const checks = [
    ["templateKey is city-gurgaon-lp", after.templateKey === "city-gurgaon-lp"],
    ["templateId is city_5", after.templateId === "city_5"],
    ["status is public", after.status === "public"],
    ["slug unchanged", after.slug === SLUG],
    ["happyCustomersPriorityCity is Gurgaon", after.happyCustomersPriorityCity === "Gurgaon"],
    ["seo.index is true", after.seo?.index === true],
    ["metaDescription is non-empty", Boolean(after.seo?.metaDescription)],
    [
      "canonical has a trailing slash",
      /\/second-hand-laptop-in-gurgaon\/$/.test(after.seo?.canonical || ""),
    ],
    ["no 1-year dataset", !after.datasets?.premiumOneYear],
    ["15 FAQs stored", (after.faq || []).length === 15],
    ["content.workshop present", Boolean(after.content?.workshop)],
    ["content.priceBands present", Boolean(after.content?.priceBands)],
    ["content.configGuide present", Boolean(after.content?.configGuide)],
    ["content.safety present", Boolean(after.content?.safety)],
    ["3 delivery tiers", (after.content?.deliveryZones?.tiers || []).length === 3],
    [
      "2 PM cutoff on the 6-hour tier",
      /2:00 PM/.test(after.content?.deliveryZones?.tiers?.[0]?.heading || ""),
    ],
    ["inspection has 11 stages", (after.content?.checklist?.items || []).length === 11],
    ["no city directory", !(after.content?.cityLinks || []).length],
    ["no 'best deals in Delhi'", !contentJson.includes("best deals in Delhi")],
    ["exactly one Noida mention", (contentJson.match(/Noida/g) || []).length === 1],
    [
      "no published check count",
      !/\b\d{1,3}[- ]?(point|checks?|examinations?)\b/i.test(contentJson),
    ],
  ];

  console.log(`\n${"=".repeat(78)}\nVERIFICATION\n${"=".repeat(78)}`);
  let failed = 0;
  for (const [label, ok] of checks) {
    if (!ok) failed += 1;
    console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  }
  console.log(
    failed === 0
      ? "\nAll checks passed."
      : `\n${failed} check(s) FAILED — restore from the backup above and investigate.`,
  );

  await mongoose.disconnect();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(async (error) => {
  console.error("\nERROR:", error.message);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
