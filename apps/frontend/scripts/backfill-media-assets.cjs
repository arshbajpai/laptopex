#!/usr/bin/env node
/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

const IMAGE_URL_PATTERN = /https?:\/\/[^\s"'<>]+?\.(?:avif|webp|png|jpe?g|gif|svg|bmp|ico|tiff?)(?:\?[^\s"'<>]*)?/gi;

function readDotEnv(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();
    if (!key || process.env[key]) {
      continue;
    }
    process.env[key] = value;
  }
}

function trimTrailingSlash(value = "") {
  return String(value || "").replace(/\/+$/, "");
}

function sanitizePathSegment(value = "") {
  return String(value || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\/|\/$/g, "");
}

function decodeSafe(value = "") {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function getS3BaseUrl() {
  const explicit = process.env.S3_PUBLIC_BASE_URL || process.env.NEXT_PUBLIC_S3_PUBLIC_BASE_URL;
  if (explicit) {
    return trimTrailingSlash(explicit);
  }

  const endpoint = trimTrailingSlash(process.env.S3_ENDPOINT || process.env.NEXT_PUBLIC_S3_ENDPOINT);
  const bucket = sanitizePathSegment(process.env.S3_BUCKET || process.env.NEXT_PUBLIC_S3_BUCKET);
  const basePath = sanitizePathSegment(process.env.S3_BASE_PATH || process.env.NEXT_PUBLIC_S3_BASE_PATH || "");
  const prefix = basePath ? `${basePath}/laptopex` : "laptopex";

  if (!endpoint || !bucket) {
    throw new Error("S3_ENDPOINT and S3_BUCKET are required.");
  }

  return `${endpoint}/${bucket}/${prefix}`;
}

function getKeyFromS3Url(url, bucket) {
  try {
    const parsed = new URL(url);
    const pathname = parsed.pathname.replace(/^\/+/, "");
    const parts = pathname.split("/");
    if (!parts.length || parts[0] !== bucket || parts.length < 2) {
      return "";
    }
    return decodeSafe(parts.slice(1).join("/"));
  } catch {
    return "";
  }
}

function getFolderFromKey(key) {
  const clean = sanitizePathSegment(key);
  if (!clean) {
    return "media-library";
  }
  const parts = clean.split("/");
  if (parts.length <= 1) {
    return "media-library";
  }
  return parts.slice(0, -1).join("/");
}

function collectImageUrls(value, targetSet) {
  if (typeof value === "string") {
    const matches = value.match(IMAGE_URL_PATTERN) || [];
    for (const match of matches) {
      targetSet.add(match);
    }
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectImageUrls(item, targetSet);
    }
    return;
  }

  if (value && typeof value === "object") {
    for (const item of Object.values(value)) {
      collectImageUrls(item, targetSet);
    }
  }
}

async function main() {
  const root = process.cwd();
  readDotEnv(path.join(root, ".env.local"));

  const uri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB;
  if (!uri || !dbName) {
    throw new Error("MONGODB_URI and MONGODB_DB are required.");
  }

  const s3BaseUrl = getS3BaseUrl();
  const bucket = sanitizePathSegment(process.env.S3_BUCKET || process.env.NEXT_PUBLIC_S3_BUCKET);

  const client = new MongoClient(uri);
  await client.connect();
  const db = client.db(dbName);

  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  const urls = new Set();
  for (const { name } of collections) {
    const cursor = db.collection(name).find({});
    while (await cursor.hasNext()) {
      const doc = await cursor.next();
      collectImageUrls(doc, urls);
    }
  }

  const candidates = Array.from(urls).filter((url) => url.startsWith(s3BaseUrl));

  const operations = [];
  for (const url of candidates) {
    const key = getKeyFromS3Url(url, bucket);
    if (!key) {
      continue;
    }
    const fileName = decodeSafe(key.split("/").pop() || "");
    const extension = (fileName.split(".").pop() || "").toLowerCase();
    operations.push({
      updateOne: {
        filter: { key },
        update: {
          $setOnInsert: {
            key,
            sizeBytes: 0,
            width: 0,
            height: 0,
            uploadedBy: "system-backfill",
            contentType: "",
          },
          $set: {
            url,
            fileName,
            fileExtension: extension,
            folder: getFolderFromKey(key),
          },
        },
        upsert: true,
      },
    });
  }

  let processed = 0;
  let upserted = 0;
  let modified = 0;
  const mediaCollection = db.collection("mediaassets");
  const chunkSize = 500;
  for (let index = 0; index < operations.length; index += chunkSize) {
    const chunk = operations.slice(index, index + chunkSize);
    const result = await mediaCollection.bulkWrite(chunk, { ordered: false });
    processed += chunk.length;
    upserted += result.upsertedCount || 0;
    modified += result.modifiedCount || 0;
  }

  await client.close();

  console.log(`Scanned image URLs: ${urls.size}`);
  console.log(`S3 candidate URLs: ${candidates.length}`);
  console.log(`Processed operations: ${processed}`);
  console.log(`Upserted: ${upserted}`);
  console.log(`Modified: ${modified}`);
}

main().catch((error) => {
  console.error(`BACKFILL_FAILED ${error.message}`);
  process.exit(1);
});

