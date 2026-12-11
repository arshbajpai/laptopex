#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");
const { loadEnvConfig } = require("@next/env");
const { MongoClient } = require("mongodb");

loadEnvConfig(process.cwd());

const applyChanges = process.argv.includes("--apply");
const backupArgument = process.argv.find((item) => item.startsWith("--backup="));
const backupPath = backupArgument ? backupArgument.slice("--backup=".length) : "";
const redundantVisitorEventIndexes = new Set([
  "rfid_1",
  "eventType_1",
  "pagePath_1",
]);

function requireVerifiedBackup() {
  if (!applyChanges) {
    return;
  }
  if (!backupPath) {
    throw new Error("--backup=<verified backup path> is required with --apply.");
  }
  const manifestPath = path.join(backupPath, "manifest.ejson");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Verified backup manifest not found at ${manifestPath}.`);
  }
}

async function dropRedundantIndexes(collection) {
  const indexes = await collection.listIndexes().toArray();
  const removable = indexes
    .map((index) => index.name)
    .filter((name) => redundantVisitorEventIndexes.has(name));

  for (const indexName of removable) {
    if (applyChanges) {
      await collection.dropIndex(indexName);
    }
    console.log(`${applyChanges ? "DROPPED" : "WOULD_DROP"} index visitorevents.${indexName}`);
  }
}

async function removeStoredUserAgents(collection) {
  const filter = { "visitor.userAgent": { $exists: true } };
  const before = await collection.countDocuments(filter);
  console.log(`visitor user-agent fields before: ${before}`);
  if (!applyChanges || before === 0) {
    return;
  }

  let removed = 0;
  while (true) {
    const rows = await collection
      .find(filter, { projection: { _id: 1 } })
      .sort({ _id: 1 })
      .limit(500)
      .batchSize(500)
      .toArray();
    if (rows.length === 0) {
      break;
    }

    const result = await collection.updateMany(
      { _id: { $in: rows.map((row) => row._id) } },
      { $unset: { "visitor.userAgent": "" } },
    );
    removed += result.modifiedCount;
    if (removed % 5000 === 0) {
      console.log(`removed visitor user-agent fields: ${removed}/${before}`);
    }
  }

  const remaining = await collection.countDocuments(filter);
  console.log(`visitor user-agent fields removed: ${removed}; remaining: ${remaining}`);
}

async function dropLegacyVisitorSessions(database) {
  const collectionInfo = await database
    .listCollections({ name: "visitorsessions" }, { nameOnly: true })
    .next();
  if (!collectionInfo) {
    console.log("legacy visitorsessions collection is already absent");
    return;
  }

  const count = await database.collection("visitorsessions").countDocuments({});
  if (applyChanges) {
    await database.collection("visitorsessions").drop();
  }
  console.log(
    `${applyChanges ? "DROPPED" : "WOULD_DROP"} legacy visitorsessions collection (${count} records)`,
  );
}

(async () => {
  requireVerifiedBackup();
  const uri = String(process.env.MONGODB_URI || "").trim();
  const databaseName = String(process.env.MONGODB_DB || "laptopex").trim();
  if (!uri) {
    throw new Error("MONGODB_URI is not configured.");
  }

  const client = new MongoClient(uri, { maxPoolSize: 2 });
  await client.connect();
  const database = client.db(databaseName);
  const visitorEvents = database.collection("visitorevents");

  console.log(`mode: ${applyChanges ? "APPLY" : "DRY_RUN"}`);
  console.log(`visitor events: ${await visitorEvents.countDocuments({})}`);
  await dropRedundantIndexes(visitorEvents);
  await dropLegacyVisitorSessions(database);
  await removeStoredUserAgents(visitorEvents);

  await client.close();
  console.log("visitor storage optimization complete");
})().catch((error) => {
  console.error(`visitor storage optimization failed: ${error.message}`);
  process.exit(1);
});
