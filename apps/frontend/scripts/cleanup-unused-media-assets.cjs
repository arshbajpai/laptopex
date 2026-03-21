#!/usr/bin/env node
/* eslint-disable no-console */
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");
const { DeleteObjectCommand, S3Client } = require("@aws-sdk/client-s3");

function readDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index === -1) continue;
    const key = trimmed.slice(0, index).trim();
    const value = trimmed.slice(index + 1).trim();
    if (!key || process.env[key]) continue;
    process.env[key] = value;
  }
}

function getRequiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not configured.`);
  return value;
}

function trimTrailingSlashes(value) {
  return String(value || "").replace(/\/+$/, "");
}

function sanitizePathSegment(value) {
  return String(value || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\/|\/$/g, "");
}

function parseS3KeyFromUrl(url, endpoint, bucket) {
  const raw = String(url || "").trim();
  if (!raw || !/^https?:\/\//i.test(raw)) {
    return "";
  }

  try {
    const parsed = new URL(raw);
    const expectedOrigin = new URL(endpoint).origin;
    if (parsed.origin !== expectedOrigin) {
      return "";
    }

    const parts = parsed.pathname.replace(/^\/+/, "").split("/");
    if (parts.length < 2) {
      return "";
    }
    const bucketFromUrl = parts.shift();
    if (bucketFromUrl !== sanitizePathSegment(bucket)) {
      return "";
    }
    return parts.join("/");
  } catch {
    return "";
  }
}

function collectUsedKeys(value, usedKeys, endpoint, bucket) {
  if (typeof value === "string") {
    const fromUrl = parseS3KeyFromUrl(value, endpoint, bucket);
    if (fromUrl) {
      usedKeys.add(fromUrl);
      return;
    }
    if (value.includes("/laptopex/") && !value.includes(" ")) {
      usedKeys.add(value.trim().replace(/^\/+/, ""));
    }
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectUsedKeys(item, usedKeys, endpoint, bucket);
    }
    return;
  }

  if (value && typeof value === "object") {
    if (typeof value.key === "string" && value.key.trim()) {
      usedKeys.add(value.key.trim().replace(/^\/+/, ""));
    }
    if (typeof value.url === "string" && value.url.trim()) {
      const fromUrl = parseS3KeyFromUrl(value.url, endpoint, bucket);
      if (fromUrl) {
        usedKeys.add(fromUrl);
      }
    }
    for (const item of Object.values(value)) {
      collectUsedKeys(item, usedKeys, endpoint, bucket);
    }
  }
}

async function main() {
  const apply = process.argv.includes("--apply");
  const projectRoot = process.cwd();
  readDotEnv(path.join(projectRoot, ".env.local"));

  const mongoUri = getRequiredEnv("MONGODB_URI");
  const mongoDbName = getRequiredEnv("MONGODB_DB");
  const bucket = getRequiredEnv("S3_BUCKET");
  const endpoint = trimTrailingSlashes(getRequiredEnv("S3_ENDPOINT"));
  const region = process.env.S3_REGION || "us-east-1";
  const accessKeyId = getRequiredEnv("S3_ACCESS_KEY");
  const secretAccessKey = getRequiredEnv("S3_SECRET_KEY");

  const mongoClient = new MongoClient(mongoUri);
  await mongoClient.connect();
  const db = mongoClient.db(mongoDbName);
  const mediaCollection = db.collection("mediaassets");

  const usedKeys = new Set();
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  const collectionNames = collections
    .map((item) => item.name)
    .filter((name) => name && name !== "mediaassets");

  for (const collectionName of collectionNames) {
    const cursor = db.collection(collectionName).find({});
    while (await cursor.hasNext()) {
      const doc = await cursor.next();
      collectUsedKeys(doc, usedKeys, endpoint, bucket);
    }
  }

  const mediaRows = await mediaCollection
    .find({}, { projection: { _id: 1, key: 1, url: 1 } })
    .toArray();
  const unusedRows = mediaRows.filter((item) => {
    const key = String(item.key || "").trim();
    if (!key) return false;
    return !usedKeys.has(key);
  });

  console.log(`Used keys discovered: ${usedKeys.size}`);
  console.log(`Media assets total: ${mediaRows.length}`);
  console.log(`Unused media assets: ${unusedRows.length}`);

  if (!apply) {
    console.log("Dry run mode. Re-run with --apply to delete unused media.");
    await mongoClient.close();
    return;
  }

  const s3Client = new S3Client({
    endpoint,
    region,
    credentials: { accessKeyId, secretAccessKey },
  });

  const deletedIds = [];
  let deletedObjects = 0;
  const failed = [];

  for (const row of unusedRows) {
    const key = String(row.key || "").trim();
    if (!key) continue;
    try {
      await s3Client.send(
        new DeleteObjectCommand({
          Bucket: bucket,
          Key: key,
        }),
      );
      deletedObjects += 1;
      deletedIds.push(row._id);
    } catch (error) {
      failed.push({ key, error: error?.message || "unknown" });
    }
  }

  if (deletedIds.length > 0) {
    await mediaCollection.deleteMany({ _id: { $in: deletedIds } });
  }

  await mongoClient.close();

  console.log(`Deleted S3 objects: ${deletedObjects}`);
  console.log(`Deleted media docs: ${deletedIds.length}`);
  console.log(`Failed deletions: ${failed.length}`);
  if (failed.length > 0) {
    console.log("Failed keys:");
    failed.slice(0, 20).forEach((item) => console.log(`- ${item.key}: ${item.error}`));
  }
}

main().catch((error) => {
  console.error(`CLEANUP_UNUSED_MEDIA_FAILED ${error.message}`);
  process.exit(1);
});
