#!/usr/bin/env node
/* eslint-disable no-console */
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const { MongoClient } = require("mongodb");
const { HeadObjectCommand, PutObjectCommand, S3Client } = require("@aws-sdk/client-s3");

const IMAGE_EXTENSION_PATTERN = /\.(avif|webp|png|jpe?g|gif|svg|bmp|ico|tiff?)$/i;
const WP_UPLOADS_MARKER = "/wp-content/uploads/";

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

function sanitizePathSegment(value) {
  return String(value || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\/|\/$/g, "");
}

function trimTrailingSlashes(value) {
  return String(value || "").replace(/\/+$/, "");
}

function encodePathSegments(value) {
  return String(value || "")
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");
}

function getS3Config() {
  const bucket = getRequiredEnv("S3_BUCKET");
  const endpoint = trimTrailingSlashes(getRequiredEnv("S3_ENDPOINT"));
  const region = process.env.S3_REGION || "us-east-1";
  const accessKeyId = getRequiredEnv("S3_ACCESS_KEY");
  const secretAccessKey = getRequiredEnv("S3_SECRET_KEY");
  const basePath = sanitizePathSegment(process.env.S3_BASE_PATH || "");
  const prefix = basePath ? `${basePath}/laptopex` : "laptopex";
  return {
    bucket,
    endpoint,
    region,
    prefix,
    credentials: { accessKeyId, secretAccessKey },
  };
}

function extractRelativePath(rawValue) {
  const input = String(rawValue || "").trim();
  if (!input) return "";

  let pathname = input;
  if (/^https?:\/\//i.test(input) || input.startsWith("//")) {
    try {
      const url = new URL(input.startsWith("//") ? `https:${input}` : input);
      pathname = url.pathname || "";
    } catch {
      return "";
    }
  }

  const markerIndex = pathname.toLowerCase().indexOf(WP_UPLOADS_MARKER);
  if (markerIndex === -1) return "";

  const relative = pathname
    .slice(markerIndex + WP_UPLOADS_MARKER.length)
    .replace(/^\/+/, "")
    .split("?")[0]
    .split("#")[0];

  if (!relative) return "";

  let decoded = relative;
  try {
    decoded = decodeURIComponent(relative);
  } catch {
    decoded = relative;
  }

  const sanitized = sanitizePathSegment(decoded);
  if (!sanitized || sanitized.includes("..")) return "";
  return IMAGE_EXTENSION_PATTERN.test(sanitized) ? sanitized : "";
}

function getMimeTypeFromPath(filePath) {
  const extension = path.extname(filePath).toLowerCase();
  switch (extension) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    case ".gif":
      return "image/gif";
    case ".svg":
      return "image/svg+xml";
    case ".avif":
      return "image/avif";
    case ".bmp":
      return "image/bmp";
    case ".ico":
      return "image/x-icon";
    case ".tif":
    case ".tiff":
      return "image/tiff";
    default:
      return "application/octet-stream";
  }
}

function toPublicUrl(config, relativePath) {
  const keyPath = `${config.prefix}/wp-content/uploads/${sanitizePathSegment(relativePath)}`;
  return `${config.endpoint}/${sanitizePathSegment(config.bucket)}/${encodePathSegments(keyPath)}`;
}

function parseS3KeyFromUrl(url, config) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    const expectedOrigin = new URL(config.endpoint).origin;
    if (parsed.origin !== expectedOrigin) return "";
    const pathParts = parsed.pathname.replace(/^\/+/, "").split("/");
    if (pathParts.length < 2) return "";
    const bucket = pathParts.shift();
    if (bucket !== sanitizePathSegment(config.bucket)) return "";
    return pathParts.join("/");
  } catch {
    return "";
  }
}

function deriveAltFromFileName(fileName = "", fallback = "") {
  const cleaned = String(fileName || "")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || String(fallback || "").trim();
}

async function fileExists(filePath) {
  try {
    await fsp.access(filePath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function ensureS3Object({
  s3Client,
  s3Config,
  relativePath,
  localUploadsRoot,
  uploadedKeys,
}) {
  const key = `${s3Config.prefix}/wp-content/uploads/${relativePath}`;
  if (uploadedKeys.has(key)) {
    return { status: "cached", key };
  }

  try {
    await s3Client.send(
      new HeadObjectCommand({
        Bucket: s3Config.bucket,
        Key: key,
      }),
    );
    uploadedKeys.add(key);
    return { status: "exists", key };
  } catch {
    // Continue with upload.
  }

  const localFilePath = path.join(localUploadsRoot, ...relativePath.split("/"));
  let buffer = null;
  if (await fileExists(localFilePath)) {
    buffer = await fsp.readFile(localFilePath);
  } else {
    const sourceUrl = `https://www.laptopex.com/wp-content/uploads/${encodePathSegments(relativePath)}`;
    const response = await fetch(sourceUrl);
    if (!response.ok) {
      return { status: "missing", key, error: `Remote fetch failed (${response.status})` };
    }
    buffer = Buffer.from(await response.arrayBuffer());
  }

  await s3Client.send(
    new PutObjectCommand({
      Bucket: s3Config.bucket,
      Key: key,
      Body: buffer,
      ContentType: getMimeTypeFromPath(relativePath),
    }),
  );

  uploadedKeys.add(key);
  return { status: "uploaded", key };
}

async function main() {
  const projectRoot = process.cwd();
  readDotEnv(path.join(projectRoot, ".env.local"));

  const mongoUri = getRequiredEnv("MONGODB_URI");
  const mongoDbName = getRequiredEnv("MONGODB_DB");
  const s3Config = getS3Config();
  const localUploadsRoot = path.resolve(projectRoot, "..", "wp-content", "uploads");

  const mongoClient = new MongoClient(mongoUri);
  await mongoClient.connect();
  const db = mongoClient.db(mongoDbName);
  const productsCollection = db.collection("products");
  const mediaCollection = db.collection("mediaassets");

  const s3Client = new S3Client({
    endpoint: s3Config.endpoint,
    region: s3Config.region,
    credentials: s3Config.credentials,
  });
  const uploadedKeys = new Set();

  const cursor = productsCollection.find({ isDeleted: false });
  let productCount = 0;
  let updatedProducts = 0;
  let migratedUrls = 0;
  let uploadedObjects = 0;
  let missingSourceFiles = 0;
  const bulkUpdates = [];
  const mediaUpserts = new Map();

  while (await cursor.hasNext()) {
    const product = await cursor.next();
    productCount += 1;

    const sourceAssets = Array.isArray(product.imageAssets) && product.imageAssets.length > 0
      ? product.imageAssets
          .map((item) => ({
            url: String(item?.url || "").trim(),
            key: String(item?.key || "").trim(),
            alt: String(item?.alt || "").trim(),
          }))
          .filter((item) => item.url)
      : Array.isArray(product.images)
        ? product.images
            .map((url) => String(url || "").trim())
            .filter(Boolean)
            .map((url) => ({ url, key: "", alt: "" }))
        : [];

    const nextAssets = [];
    const seenUrls = new Set();
    let changed = false;

    for (const item of sourceAssets) {
      let nextUrl = String(item.url || "").trim();
      let nextKey = String(item.key || "").trim();
      let nextAlt = String(item.alt || "").trim();

      const relativePath = extractRelativePath(nextUrl);
      if (relativePath) {
        const ensureResult = await ensureS3Object({
          s3Client,
          s3Config,
          relativePath,
          localUploadsRoot,
          uploadedKeys,
        });
        if (ensureResult.status === "uploaded") {
          uploadedObjects += 1;
        } else if (ensureResult.status === "missing") {
          missingSourceFiles += 1;
        } else {
          // exists/cached
        }

        if (ensureResult.status !== "missing") {
          const resolvedUrl = toPublicUrl(s3Config, relativePath);
          const resolvedKey = `${s3Config.prefix}/wp-content/uploads/${relativePath}`;
          if (resolvedUrl !== nextUrl || resolvedKey !== nextKey) {
            changed = true;
            migratedUrls += 1;
          }
          nextUrl = resolvedUrl;
          nextKey = resolvedKey;
        }
      }

      if (!nextKey) {
        nextKey = parseS3KeyFromUrl(nextUrl, s3Config);
      }

      const fileNameFromUrl = (() => {
        try {
          const parsed = new URL(nextUrl);
          const lastPart = parsed.pathname.split("/").pop() || "";
          return decodeURIComponent(lastPart);
        } catch {
          return path.basename(nextUrl);
        }
      })();

      const derivedAlt = deriveAltFromFileName(fileNameFromUrl, product.title || "");
      if (!nextAlt && derivedAlt) {
        nextAlt = derivedAlt;
        changed = true;
      }

      if (!nextUrl || seenUrls.has(nextUrl)) {
        continue;
      }
      seenUrls.add(nextUrl);
      nextAssets.push({
        url: nextUrl,
        key: nextKey,
        alt: nextAlt,
      });

      if (nextKey) {
        mediaUpserts.set(nextKey, {
          key: nextKey,
          url: nextUrl,
          fileName: fileNameFromUrl || "image",
          fileExtension: (path.extname(fileNameFromUrl || "").replace(/^\./, "").toLowerCase() || ""),
          contentType: getMimeTypeFromPath(fileNameFromUrl || ""),
          folder: "products",
          alt: nextAlt,
        });
      }
    }

    const nextImages = nextAssets.map((item) => item.url);
    const prevImages = Array.isArray(product.images)
      ? product.images.map((item) => String(item || "").trim()).filter(Boolean)
      : [];
    const prevAssetsComparable = Array.isArray(product.imageAssets)
      ? product.imageAssets
          .map((item) => ({
            url: String(item?.url || "").trim(),
            key: String(item?.key || "").trim(),
            alt: String(item?.alt || "").trim(),
          }))
          .filter((item) => item.url)
      : [];

    if (
      !changed &&
      JSON.stringify(prevImages) === JSON.stringify(nextImages) &&
      JSON.stringify(prevAssetsComparable) === JSON.stringify(nextAssets)
    ) {
      continue;
    }

    bulkUpdates.push({
      updateOne: {
        filter: { _id: product._id },
        update: {
          $set: {
            images: nextImages,
            imageAssets: nextAssets,
          },
        },
      },
    });
    updatedProducts += 1;
  }

  if (bulkUpdates.length > 0) {
    await productsCollection.bulkWrite(bulkUpdates, { ordered: false });
  }

  const mediaOps = Array.from(mediaUpserts.values()).map((item) => ({
    updateOne: {
      filter: { key: item.key },
      update: {
        $set: {
          url: item.url,
          fileName: item.fileName,
          fileExtension: item.fileExtension,
          contentType: item.contentType,
          folder: item.folder,
          alt: item.alt,
          uploadedBy: "system-product-image-migration",
        },
      },
      upsert: true,
    },
  }));
  if (mediaOps.length > 0) {
    await mediaCollection.bulkWrite(mediaOps, { ordered: false });
  }

  await mongoClient.close();

  console.log("PRODUCT_IMAGE_MIGRATION_DONE");
  console.log(`Products scanned: ${productCount}`);
  console.log(`Products updated: ${updatedProducts}`);
  console.log(`Legacy URLs migrated: ${migratedUrls}`);
  console.log(`Objects uploaded: ${uploadedObjects}`);
  console.log(`Missing source files: ${missingSourceFiles}`);
  console.log(`Media upserts: ${mediaOps.length}`);
}

main().catch((error) => {
  console.error(`PRODUCT_IMAGE_MIGRATION_FAILED ${error.message}`);
  process.exit(1);
});
