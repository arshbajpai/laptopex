#!/usr/bin/env node

const { loadEnvConfig } = require("@next/env");
const mongoose = require("mongoose");

loadEnvConfig(process.cwd());

const COLLECTION_NAME = "visitorevents";

function normalizeText(value) {
  return String(value || "").trim();
}

function parsePositiveInteger(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

function buildIndexSpecs() {
  const specs = [
    { key: { rfid: 1 }, name: "rfid_1" },
    { key: { sessionId: 1 }, name: "sessionId_1" },
    { key: { eventType: 1 }, name: "eventType_1" },
    { key: { eventAt: 1 }, name: "eventAt_1" },
    { key: { pagePath: 1 }, name: "pagePath_1" },
    { key: { eventType: 1, eventAt: -1 }, name: "eventType_1_eventAt_-1" },
    { key: { rfid: 1, eventType: 1, eventAt: -1 }, name: "rfid_1_eventType_1_eventAt_-1" },
    {
      key: { eventType: 1, "metadata.whatsappCountable": 1, eventAt: -1 },
      name: "eventType_1_metadata.whatsappCountable_1_eventAt_-1",
    },
    { key: { pagePath: 1, eventAt: -1 }, name: "pagePath_1_eventAt_-1" },
    { key: { "metadata.productSlug": 1, eventAt: -1 }, name: "metadata.productSlug_1_eventAt_-1" },
    { key: { "metadata.categorySlug": 1, eventAt: -1 }, name: "metadata.categorySlug_1_eventAt_-1" },
  ];

  const ttlDays = parsePositiveInteger(process.env.VISITOR_EVENTS_TTL_DAYS);
  if (ttlDays) {
    specs.push({
      key: { eventAt: 1 },
      name: "eventAt_ttl",
      expireAfterSeconds: ttlDays * 24 * 60 * 60,
    });
  }

  return specs;
}

async function ensureCollection(db, collectionName) {
  const collections = await db.listCollections({ name: collectionName }, { nameOnly: true }).toArray();
  if (collections.length > 0) {
    return false;
  }
  await db.createCollection(collectionName);
  return true;
}

async function main() {
  const mongoUri = normalizeText(process.env.MONGODB_URI);
  const mongoDb = normalizeText(process.env.MONGODB_DB || "laptopex");

  if (!mongoUri) {
    throw new Error("MONGODB_URI is required.");
  }

  const connection = await mongoose.connect(mongoUri, {
    dbName: mongoDb,
    autoIndex: false,
    bufferCommands: false,
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 10_000,
  });

  try {
    const db = connection.connection.db;
    const createdCollection = await ensureCollection(db, COLLECTION_NAME);
    const indexSpecs = buildIndexSpecs();

    const collection = db.collection(COLLECTION_NAME);
    const createdIndexNames = await collection.createIndexes(indexSpecs);
    const indexes = await collection.indexes();

    console.log(
      JSON.stringify(
        {
          success: true,
          db: mongoDb,
          collection: COLLECTION_NAME,
          collectionCreated: createdCollection,
          requestedIndexCount: indexSpecs.length,
          createdOrConfirmedIndexes: createdIndexNames,
          finalIndexes: indexes.map((index) => index.name),
        },
        null,
        2,
      ),
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error("[repair-visitorevents-collection] failed:", error.message || error);
  process.exit(1);
});
