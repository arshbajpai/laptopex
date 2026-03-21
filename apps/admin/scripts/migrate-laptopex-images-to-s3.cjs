#!/usr/bin/env node
/* eslint-disable no-console */
const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const { execSync } = require("child_process");
const { MongoClient } = require("mongodb");
const { HeadObjectCommand, PutObjectCommand, S3Client } = require("@aws-sdk/client-s3");

const IMAGE_EXTENSION_PATTERN = /\.(avif|webp|png|jpe?g|gif|svg|bmp|ico|tiff?)$/i;
const ABSOLUTE_UPLOAD_URL_PATTERN =
  /https?:\/\/(?:www\.)?(?:laptopex\.com|localhost(?::\d+)?)(?:\/laptopex)?\/wp-content\/uploads\/[^\s"'<>)]*/gi;
const RELATIVE_UPLOAD_URL_PATTERN_WITH_PREFIX = /(^|[\s"'(=])\/wp-content\/uploads\/[^\s"'<>)]*/gi;
const DUPLICATED_S3_UPLOAD_PATTERN =
  /(https?:\/\/[^\s"'<>)]*\/laptopex)https?:\/\/[^\s"'<>)]*\/laptopex\/wp-content\/uploads\/([^\s"'<>)]*)/gi;
const TEXT_FILE_PATTERN = /\.(js|jsx|ts|tsx|mjs|cjs|json|md|html|css|txt|xml|yml|yaml)$/i;
const WP_UPLOADS_MARKER = "/wp-content/uploads/";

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

function sanitizePathSegment(value) {
  return String(value || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\/|\/$/g, "");
}

function toForwardSlashPath(value) {
  return String(value || "").replace(/\\/g, "/");
}

function trimTrailingSlashes(value) {
  return String(value || "").replace(/\/+$/, "");
}

function encodePathSegments(value) {
  return String(value || "")
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function getRequiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not configured.`);
  }
  return value;
}

function getS3Config() {
  const bucket = getRequiredEnv("S3_BUCKET");
  const endpoint = trimTrailingSlashes(getRequiredEnv("S3_ENDPOINT"));
  const region = process.env.S3_REGION || "us-east-1";
  const accessKeyId = getRequiredEnv("S3_ACCESS_KEY");
  const secretAccessKey = getRequiredEnv("S3_SECRET_KEY");
  const basePath = sanitizePathSegment(process.env.S3_BASE_PATH || "");
  const prefix = basePath ? `${basePath}/laptopex` : "laptopex";
  const publicBaseUrl = process.env.S3_PUBLIC_BASE_URL
    ? trimTrailingSlashes(process.env.S3_PUBLIC_BASE_URL)
    : `${endpoint}/${sanitizePathSegment(bucket)}/${prefix}`;

  return {
    bucket,
    endpoint,
    region,
    prefix,
    publicBaseUrl,
    credentials: { accessKeyId, secretAccessKey },
  };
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

function extractRelativePath(rawValue) {
  const input = String(rawValue || "").trim();
  if (!input) {
    return "";
  }

  let pathname = input;
  if (/^https?:\/\//i.test(input) || input.startsWith("//")) {
    try {
      const url = new URL(input.startsWith("//") ? `https:${input}` : input);
      pathname = url.pathname || "";
    } catch {
      return "";
    }
  }

  const normalizedPathname = toForwardSlashPath(pathname);
  const markerIndex = normalizedPathname.toLowerCase().indexOf(WP_UPLOADS_MARKER);
  if (markerIndex === -1) {
    return "";
  }

  const relativePathRaw = normalizedPathname
    .slice(markerIndex + WP_UPLOADS_MARKER.length)
    .replace(/^\/+/, "")
    .split("?")[0]
    .split("#")[0];

  if (!relativePathRaw) {
    return "";
  }

  let decodedRelativePath = relativePathRaw;
  try {
    decodedRelativePath = decodeURIComponent(relativePathRaw);
  } catch {
    decodedRelativePath = relativePathRaw;
  }

  const safeRelativePath = sanitizePathSegment(decodedRelativePath);
  if (!safeRelativePath || safeRelativePath.includes("..")) {
    return "";
  }

  return IMAGE_EXTENSION_PATTERN.test(safeRelativePath) ? safeRelativePath : "";
}

function collectRelativePathsFromText(text, targetSet) {
  if (typeof text !== "string" || !text) {
    return;
  }

  const matches = [
    ...(text.match(ABSOLUTE_UPLOAD_URL_PATTERN) || []),
    ...((text.match(RELATIVE_UPLOAD_URL_PATTERN_WITH_PREFIX) || []).map((match) =>
      match.replace(/^[\s"'(=]/, ""),
    )),
    ...((text.match(DUPLICATED_S3_UPLOAD_PATTERN) || []).map((match) => {
      const nestedUrlStart = match.indexOf("https://", 8);
      return nestedUrlStart >= 0 ? match.slice(nestedUrlStart) : match;
    })),
  ];

  for (const match of matches) {
    const relativePath = extractRelativePath(match);
    if (relativePath) {
      targetSet.add(relativePath);
    }
  }
}

function replaceLegacyUrlsInText(text, toPublicUrl) {
  if (typeof text !== "string" || !text) {
    return { value: text, changed: false };
  }

  let changed = false;
  let output = text.replace(DUPLICATED_S3_UPLOAD_PATTERN, (match, __, relativePathSuffix) => {
    const relativePath = extractRelativePath(`/wp-content/uploads/${relativePathSuffix}`);
    if (!relativePath) {
      return match;
    }
    const nextValue = toPublicUrl(relativePath);
    if (nextValue !== match) {
      changed = true;
    }
    return nextValue;
  });

  output = output.replace(ABSOLUTE_UPLOAD_URL_PATTERN, (match) => {
    const relativePath = extractRelativePath(match);
    if (!relativePath) {
      return match;
    }
    const nextValue = toPublicUrl(relativePath);
    if (nextValue && nextValue !== match) {
      changed = true;
      return nextValue;
    }
    return match;
  });

  output = output.replace(RELATIVE_UPLOAD_URL_PATTERN_WITH_PREFIX, (match, prefix = "") => {
    const pathWithMarker = match.slice(prefix.length);
    const relativePath = extractRelativePath(pathWithMarker);
    if (!relativePath) {
      return match;
    }
    const nextValue = toPublicUrl(relativePath);
    if (nextValue && `${prefix}${nextValue}` !== match) {
      changed = true;
      return `${prefix}${nextValue}`;
    }
    return match;
  });

  return {
    value: output,
    changed,
  };
}

function collectRelativePathsFromValue(value, targetSet) {
  if (typeof value === "string") {
    collectRelativePathsFromText(value, targetSet);
    return;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectRelativePathsFromValue(item, targetSet);
    }
    return;
  }

  if (value && typeof value === "object") {
    for (const item of Object.values(value)) {
      collectRelativePathsFromValue(item, targetSet);
    }
  }
}

function rewriteDocumentValue(value, toPublicUrl) {
  if (typeof value === "string") {
    return replaceLegacyUrlsInText(value, toPublicUrl);
  }

  if (Array.isArray(value)) {
    let changed = false;
    const nextArray = value.map((item) => {
      const rewritten = rewriteDocumentValue(item, toPublicUrl);
      if (rewritten.changed) {
        changed = true;
      }
      return rewritten.value;
    });

    return {
      value: changed ? nextArray : value,
      changed,
    };
  }

  if (value && typeof value === "object") {
    let changed = false;
    const nextObject = {};
    for (const [key, item] of Object.entries(value)) {
      const rewritten = rewriteDocumentValue(item, toPublicUrl);
      if (rewritten.changed) {
        changed = true;
      }
      nextObject[key] = rewritten.value;
    }

    return {
      value: changed ? nextObject : value,
      changed,
    };
  }

  return {
    value,
    changed: false,
  };
}

async function fileExists(filePath) {
  try {
    await fsp.access(filePath, fs.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function collectRelativePathsFromInstagramFolder(root, targetSet) {
  const instagramFolder = path.join(root, "sb-instagram-feed-images");
  if (!(await fileExists(instagramFolder))) {
    return;
  }

  const entries = await fsp.readdir(instagramFolder, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) {
      continue;
    }

    if (!IMAGE_EXTENSION_PATTERN.test(entry.name)) {
      continue;
    }

    targetSet.add(`sb-instagram-feed-images/${entry.name}`);
  }
}

async function ensureS3Object({
  s3Client,
  config,
  relativePath,
  localUploadsRoot,
  uploadedKeys,
}) {
  const key = `${config.prefix}/wp-content/uploads/${relativePath}`;
  if (uploadedKeys.has(key)) {
    return;
  }

  try {
    await s3Client.send(
      new HeadObjectCommand({
        Bucket: config.bucket,
        Key: key,
      }),
    );
    uploadedKeys.add(key);
    return { status: "exists" };
  } catch {
    // Continue to upload.
  }

  const localFilePath = path.join(
    localUploadsRoot,
    ...relativePath.split("/"),
  );

  let buffer = null;
  if (await fileExists(localFilePath)) {
    buffer = await fsp.readFile(localFilePath);
  } else {
    const sourceUrl = `https://www.laptopex.com/wp-content/uploads/${encodePathSegments(relativePath)}`;
    const response = await fetch(sourceUrl);
    if (!response.ok) {
      return {
        status: "missing",
        error: `Failed to fetch remote file: ${sourceUrl} (${response.status})`,
      };
    }
    const arrayBuffer = await response.arrayBuffer();
    buffer = Buffer.from(arrayBuffer);
  }

  await s3Client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: buffer,
      ContentType: getMimeTypeFromPath(relativePath),
    }),
  );

  uploadedKeys.add(key);
  return { status: "uploaded" };
}

function toPublicUrlFactory(config) {
  return (relativePath) => {
    const keyPath = `${config.prefix}/wp-content/uploads/${sanitizePathSegment(relativePath)}`;
    return `${config.endpoint}/${sanitizePathSegment(config.bucket)}/${encodePathSegments(keyPath)}`;
  };
}

function getTrackedTextFiles(repoRoot) {
  let output = "";
  try {
    output = execSync("git ls-files", {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    output = execSync('"C:\\Program Files\\Git\\cmd\\git.exe" ls-files', {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  }

  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((filePath) => TEXT_FILE_PATTERN.test(filePath));
}

async function main() {
  const repoRoot = process.cwd();
  readDotEnv(path.join(repoRoot, ".env.local"));

  const mongoUri = getRequiredEnv("MONGODB_URI");
  const mongoDbName = getRequiredEnv("MONGODB_DB");
  const s3Config = getS3Config();
  const toPublicUrl = toPublicUrlFactory(s3Config);
  const localUploadsRoot = path.resolve(repoRoot, "..", "wp-content", "uploads");

  const discoveredRelativePaths = new Set();
  const trackedFiles = getTrackedTextFiles(repoRoot);

  for (const relativeFilePath of trackedFiles) {
    const absolutePath = path.join(repoRoot, relativeFilePath);
    const text = await fsp.readFile(absolutePath, "utf8");
    collectRelativePathsFromText(text, discoveredRelativePaths);
  }

  await collectRelativePathsFromInstagramFolder(localUploadsRoot, discoveredRelativePaths);

  const mongoClient = new MongoClient(mongoUri);
  await mongoClient.connect();
  const db = mongoClient.db(mongoDbName);
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  const collectionNames = collections.map((item) => item.name).filter(Boolean);

  for (const collectionName of collectionNames) {
    const collection = db.collection(collectionName);
    const cursor = collection.find({});
    while (await cursor.hasNext()) {
      const doc = await cursor.next();
      collectRelativePathsFromValue(doc, discoveredRelativePaths);
    }
  }

  console.log(`Discovered image paths: ${discoveredRelativePaths.size}`);

  const s3Client = new S3Client({
    endpoint: s3Config.endpoint,
    region: s3Config.region,
    credentials: s3Config.credentials,
  });

  const uploadedKeys = new Set();
  let uploadedCount = 0;
  let skippedMissingCount = 0;
  const missingPaths = [];
  for (const relativePath of discoveredRelativePaths) {
    const result = await ensureS3Object({
      s3Client,
      config: s3Config,
      relativePath,
      localUploadsRoot,
      uploadedKeys,
    });
    if (result?.status === "missing") {
      skippedMissingCount += 1;
      missingPaths.push(relativePath);
      continue;
    }

    uploadedCount += 1;
    if (uploadedCount % 50 === 0) {
      console.log(`Uploaded/verified: ${uploadedCount}/${discoveredRelativePaths.size}`);
    }
  }

  let updatedFileCount = 0;
  for (const relativeFilePath of trackedFiles) {
    const absolutePath = path.join(repoRoot, relativeFilePath);
    const text = await fsp.readFile(absolutePath, "utf8");
    const rewritten = replaceLegacyUrlsInText(text, toPublicUrl);
    if (!rewritten.changed) {
      continue;
    }

    await fsp.writeFile(absolutePath, rewritten.value, "utf8");
    updatedFileCount += 1;
  }

  let updatedDocumentCount = 0;
  for (const collectionName of collectionNames) {
    const collection = db.collection(collectionName);
    const cursor = collection.find({});
    while (await cursor.hasNext()) {
      const doc = await cursor.next();
      const rewritten = rewriteDocumentValue(doc, toPublicUrl);
      if (!rewritten.changed) {
        continue;
      }

      await collection.replaceOne({ _id: doc._id }, rewritten.value);
      updatedDocumentCount += 1;
    }
  }

  await mongoClient.close();

  console.log(`Uploaded/verified objects: ${uploadedCount}`);
  console.log(`Skipped missing source images: ${skippedMissingCount}`);
  console.log(`Updated files: ${updatedFileCount}`);
  console.log(`Updated Mongo documents: ${updatedDocumentCount}`);
  console.log(`Public uploads base: ${s3Config.publicBaseUrl}/wp-content/uploads`);
  if (missingPaths.length > 0) {
    await fsp.writeFile(
      path.join(repoRoot, "scripts", "missing-image-paths.log"),
      `${missingPaths.join("\n")}\n`,
      "utf8",
    );
    console.log(`Missing source image list saved at scripts/missing-image-paths.log`);
  }
}

main().catch((error) => {
  console.error(`MIGRATION_FAILED ${error.message}`);
  process.exit(1);
});
