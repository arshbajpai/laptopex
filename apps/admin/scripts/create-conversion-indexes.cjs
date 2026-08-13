#!/usr/bin/env node
/**
 * Creates every index this feature depends on, and proves it did.
 *
 * This script is NOT optional. apps/admin/lib/mongodb.js sets
 *   autoIndex: process.env.NODE_ENV !== "production"
 * so on the server Mongoose creates nothing. A schema that says `index: true`
 * gets no index in production, and the queue's uniqueness guarantee - the thing
 * that stops a double-clicked button producing two conversions - would simply
 * not exist.
 *
 * Idempotent: createIndex is a no-op when an identical index is already there,
 * and an existing-but-differently-named equivalent is reported rather than
 * treated as a failure.
 *
 * Usage:
 *   node scripts/create-conversion-indexes.cjs
 *   node scripts/create-conversion-indexes.cjs --dry-run
 */

const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

function loadEnv(file) {
  const env = {};
  if (!fs.existsSync(file)) {
    return env;
  }
  fs.readFileSync(file, "utf8")
    .split(/\r?\n/)
    .forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) {
        return;
      }
      const eq = trimmed.indexOf("=");
      if (eq === -1) {
        return;
      }
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      env[key] = value;
    });
  return env;
}

const DRY_RUN = process.argv.includes("--dry-run");

/**
 * Every index added by the potential-lead / conversion-queue work.
 *
 * The CrmLead entries mirror `index: true` in models/CrmLead.js. The queue's
 * (leadId, conversionKind) unique index is the load-bearing one: it is the
 * idempotency guarantee for the whole upload path.
 */
const INDEXES = [
  {
    collection: "crmleads",
    name: "potentialLeadConversionSent_1",
    keys: { potentialLeadConversionSent: 1 },
    options: {},
    why: "find conversions that have not reached Google yet",
  },
  {
    collection: "crmleads",
    name: "potentialLeadSkipReason_1",
    keys: { potentialLeadSkipReason: 1 },
    options: {},
    why: "report why potential-lead uploads were skipped",
  },
  {
    collection: "crmleads",
    name: "potentialLeadDoubleCounted_1",
    keys: { potentialLeadDoubleCounted: 1 },
    options: {},
    why: "the exact list the phase 2 retraction backfill works from",
  },
  {
    collection: "crmleads",
    name: "clientType_1_createdAt_-1",
    keys: { clientType: 1, createdAt: -1 },
    options: {},
    why: "corporate vs non-corporate reporting",
  },
  {
    collection: "conversionuploadqueues",
    name: "leadId_1_conversionKind_1",
    keys: { leadId: 1, conversionKind: 1 },
    options: { unique: true },
    why: "IDEMPOTENCY - stops one lead producing two uploads of the same conversion",
  },
  {
    collection: "conversionuploadqueues",
    name: "status_1_nextAttemptAt_1",
    keys: { status: 1, nextAttemptAt: 1 },
    options: {},
    why: "the drain claim query",
  },
  // The three below serve the CRM > Google Conversions listing. That page
  // filters on conversionAt and sorts by it, so without an index every page
  // view is a full collection scan plus an in-memory sort - which Mongo
  // aborts once the queue outgrows the 32MB sort limit.
  {
    collection: "conversionuploadqueues",
    name: "conversionAt_-1",
    keys: { conversionAt: -1 },
    options: {},
    why: "Google Conversions page: default sort and date-range filter",
  },
  {
    collection: "conversionuploadqueues",
    name: "conversionKind_1_conversionAt_-1",
    keys: { conversionKind: 1, conversionAt: -1 },
    options: {},
    why: "Google Conversions page: filter by conversion type, still sorted",
  },
  {
    collection: "conversionuploadqueues",
    name: "createdAt_-1",
    keys: { createdAt: -1 },
    options: {},
    why: "Google Conversions page: sort by enqueue time",
  },
];

function sameKeys(a, b) {
  const ak = Object.keys(a);
  const bk = Object.keys(b);
  if (ak.length !== bk.length) {
    return false;
  }
  return ak.every((key, index) => bk[index] === key && Number(a[key]) === Number(b[key]));
}

(async () => {
  const env = loadEnv(path.join(__dirname, "..", ".env.local"));
  const uri = process.env.MONGODB_URI || env.MONGODB_URI;
  if (!uri) {
    console.error("MONGODB_URI not found in environment or apps/admin/.env.local");
    process.exit(1);
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 20000, family: 4 });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || env.MONGODB_DB || "laptopex");

  console.log(`Database: ${db.databaseName}${DRY_RUN ? "   (DRY RUN - nothing will be created)" : ""}\n`);

  let created = 0;
  let existed = 0;
  let failed = 0;

  for (const spec of INDEXES) {
    const collection = db.collection(spec.collection);
    const existing = await collection.indexes().catch(() => []);
    const match = existing.find((item) => sameKeys(item.key || {}, spec.keys));

    if (match) {
      const uniqueWanted = Boolean(spec.options.unique);
      const uniqueActual = Boolean(match.unique);
      if (uniqueWanted !== uniqueActual) {
        console.log(
          `  MISMATCH ${spec.collection}.${match.name} exists but unique=${uniqueActual}, wanted unique=${uniqueWanted}`,
        );
        console.log("           Drop it manually and re-run - this script will not drop indexes.");
        failed += 1;
      } else {
        console.log(`  EXISTS   ${spec.collection}.${match.name}`);
        existed += 1;
      }
      continue;
    }

    if (DRY_RUN) {
      console.log(`  WOULD    ${spec.collection}.${spec.name}  (${spec.why})`);
      continue;
    }

    try {
      const name = await collection.createIndex(spec.keys, { name: spec.name, ...spec.options });
      console.log(`  CREATED  ${spec.collection}.${name}  (${spec.why})`);
      created += 1;
    } catch (error) {
      // A unique index cannot be built if duplicates already exist. Say so
      // plainly instead of failing with a raw driver error.
      const duplicate = error?.code === 11000 || /duplicate key/i.test(String(error?.message));
      console.log(`  FAILED   ${spec.collection}.${spec.name}: ${error?.message || error}`);
      if (duplicate) {
        console.log(
          "           Existing duplicate rows block this unique index. Resolve the duplicates first.",
        );
      }
      failed += 1;
    }
  }

  // Verification pass. The point of this script is proof, not hope.
  console.log("\nVerification - indexes now present:\n");
  const collections = [...new Set(INDEXES.map((item) => item.collection))];
  const missing = [];

  for (const name of collections) {
    const exists = await db.listCollections({ name }).hasNext();
    if (!exists) {
      console.log(`  ${name}: COLLECTION DOES NOT EXIST YET`);
      // The queue collection is created on first write, so this is expected
      // before any conversion has been queued.
      INDEXES.filter((item) => item.collection === name).forEach((item) => {
        missing.push(`${name}.${item.name}`);
      });
      continue;
    }
    const indexes = await db.collection(name).indexes();
    console.log(`  ${name}:`);
    indexes.forEach((index) => {
      const flags = index.unique ? "  [unique]" : "";
      console.log(`      ${index.name}  ${JSON.stringify(index.key)}${flags}`);
    });
    INDEXES.filter((item) => item.collection === name).forEach((spec) => {
      if (!indexes.find((item) => sameKeys(item.key || {}, spec.keys))) {
        missing.push(`${name}.${spec.name}`);
      }
    });
    console.log("");
  }

  console.log(`Summary: ${created} created, ${existed} already present, ${failed} failed`);

  if (missing.length > 0 && !DRY_RUN) {
    console.log(`\nMISSING (${missing.length}):`);
    missing.forEach((item) => console.log(`  - ${item}`));
    console.log(
      "\nIf conversionuploadqueues does not exist yet, queue one conversion and re-run this script.",
    );
  }

  await client.close();
  process.exit(failed > 0 ? 1 : 0);
})().catch((error) => {
  console.error("create-conversion-indexes failed:", error?.message || error);
  process.exit(1);
});
