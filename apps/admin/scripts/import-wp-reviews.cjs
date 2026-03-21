#!/usr/bin/env node
/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { MongoClient, ObjectId } = require("mongodb");
const { PutObjectCommand, S3Client } = require("@aws-sdk/client-s3");

function readIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
    return "";
  }
  return fs.readFileSync(filePath, "utf8");
}

function parseEnvText(text) {
  const result = {};
  const lines = String(text || "").split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }

  return result;
}

function parseWpConfig(wpConfigText) {
  const getDefine = (name) => {
    const regex = new RegExp(`define\\(\\s*['"]${name}['"]\\s*,\\s*['"]([^'"]*)['"]\\s*\\)`);
    const match = wpConfigText.match(regex);
    return match ? match[1] : "";
  };

  const prefixMatch = wpConfigText.match(/\$table_prefix\s*=\s*['"]([^'"]+)['"]\s*;/);
  const dbHostRaw = getDefine("DB_HOST") || "localhost";
  const [host, portRaw] = dbHostRaw.split(":");
  const port = Number(portRaw || "3306");

  return {
    dbName: getDefine("DB_NAME"),
    dbUser: getDefine("DB_USER"),
    dbPassword: getDefine("DB_PASSWORD"),
    dbHost: host || "localhost",
    dbPort: Number.isFinite(port) ? port : 3306,
    tablePrefix: prefixMatch ? prefixMatch[1] : "wp_",
  };
}

function loadMongoConfig(projectRoot) {
  const env = {
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env"))),
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env.local"))),
  };

  return {
    uri: env.MONGODB_URI || "",
    dbName: env.MONGODB_DB || "laptopex",
    siteUrl: env.NEXT_PUBLIC_SITE_URL || "https://www.laptopex.com",
    s3: {
      bucket: env.S3_BUCKET || "",
      endpoint: String(env.S3_ENDPOINT || "").replace(/\/+$/, ""),
      region: env.S3_REGION || "us-east-1",
      accessKey: env.S3_ACCESS_KEY || "",
      secretKey: env.S3_SECRET_KEY || "",
      basePath: String(env.S3_BASE_PATH || "")
        .trim()
        .replace(/\\/g, "/")
        .replace(/^\/+|\/+$/g, ""),
    },
  };
}

function sanitizePathSegment(value) {
  return String(value || "")
    .trim()
    .replace(/\\/g, "/")
    .replace(/\/+/g, "/")
    .replace(/^\/+|\/+$/g, "");
}

function encodePathSegments(value) {
  return String(value || "")
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function normalizeSiteUrl(siteUrl) {
  return String(siteUrl || "").replace(/\/+$/, "");
}

function buildImageOrVideoUrl(siteUrl, attachedFile) {
  if (!attachedFile) {
    return "";
  }

  const file = String(attachedFile).trim();
  if (!file) {
    return "";
  }

  if (/^https?:\/\//i.test(file)) {
    return file;
  }

  const base = normalizeSiteUrl(siteUrl);
  const cleanPath = file.replace(/^\/+/, "");

  if (cleanPath.startsWith("wp-content/uploads/")) {
    return `${base}/${cleanPath}`;
  }

  return `${base}/wp-content/uploads/${cleanPath}`;
}

function decodeHexValue(value) {
  if (!value || value === "NULL") {
    return "";
  }

  try {
    return Buffer.from(value, "hex").toString("utf8");
  } catch {
    return "";
  }
}

function parsePositiveInt(value, fallback = 0) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback;
  }
  return parsed;
}

function parseDate(value) {
  if (!value) {
    return new Date();
  }
  const normalized = String(value).trim().replace(" ", "T");
  const date = new Date(normalized.endsWith("Z") ? normalized : `${normalized}Z`);
  if (Number.isNaN(date.getTime())) {
    return new Date();
  }
  return date;
}

function normalizeText(value) {
  return String(value || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

function normalizeEmail(value) {
  return normalizeText(value).toLowerCase();
}

function parseRating(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  if (parsed < 1 || parsed > 5) {
    return 0;
  }
  return parsed;
}

function computeAverageRating({
  ratingProductQuality,
  ratingService,
  ratingDelivery,
  ratingSupport,
}) {
  const values = [
    Number(ratingProductQuality) || 0,
    Number(ratingService) || 0,
    Number(ratingDelivery) || 0,
    Number(ratingSupport) || 0,
  ];
  const valid = values.filter((item) => item >= 1 && item <= 5);
  if (!valid.length) {
    return 0;
  }
  const total = valid.reduce((sum, item) => sum + item, 0);
  return Number((total / valid.length).toFixed(2));
}

function normalizeLabelKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function unescapeSerializedString(value) {
  return String(value || "")
    .replace(/\\\\/g, "\\")
    .replace(/\\"/g, '"')
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "");
}

function parseIvoleQuestions(serialized) {
  const output = {
    condition: 0,
    performance: 0,
    battery: 0,
    experience: "",
    valueForMoney: "",
  };

  const input = String(serialized || "");
  if (!input) {
    return output;
  }

  const pattern =
    /s:\d+:"type";s:\d+:"((?:[^"\\]|\\.)*)";s:\d+:"title";s:\d+:"((?:[^"\\]|\\.)*)";s:\d+:"label";s:\d+:"((?:[^"\\]|\\.)*)";s:\d+:"value";s:\d+:"((?:[^"\\]|\\.)*)";s:\d+:"values";/g;

  let match = pattern.exec(input);
  while (match) {
    const type = normalizeText(unescapeSerializedString(match[1]));
    const label = normalizeText(unescapeSerializedString(match[3]));
    const value = normalizeText(unescapeSerializedString(match[4]));
    const key = normalizeLabelKey(label);

    if (type === "rating") {
      const rating = parseRating(value);
      if (key.includes("condition") && rating) {
        output.condition = rating;
      } else if (key.includes("performance") && rating) {
        output.performance = rating;
      } else if (key.includes("battery") && rating) {
        output.battery = rating;
      }
    } else {
      if ((key.includes("experiance") || key.includes("experience")) && value) {
        output.experience = value;
      } else if (key.includes("value for money") && value) {
        output.valueForMoney = value;
      }
    }

    match = pattern.exec(input);
  }

  return output;
}

function getMimeTypeFromPath(filePath) {
  const extension = path.extname(String(filePath || "")).toLowerCase();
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
    case ".avif":
      return "image/avif";
    case ".bmp":
      return "image/bmp";
    case ".svg":
      return "image/svg+xml";
    case ".mp4":
      return "video/mp4";
    case ".webm":
      return "video/webm";
    case ".mov":
      return "video/quicktime";
    default:
      return "application/octet-stream";
  }
}

function toS3PublicUrl(config, relativePath) {
  const key = `${config.prefix}/wp-content/uploads/${sanitizePathSegment(relativePath)}`;
  return `${config.endpoint}/${sanitizePathSegment(config.bucket)}/${encodePathSegments(key)}`;
}

function runMysqlQuery(mysqlConfig, query) {
  const mysqlBin = process.env.MYSQL_BIN || "C:\\xampp\\mysql\\bin\\mysql.exe";
  const args = [
    "-h",
    mysqlConfig.dbHost,
    "-P",
    String(mysqlConfig.dbPort),
    "-u",
    mysqlConfig.dbUser,
  ];

  if (mysqlConfig.dbPassword) {
    args.push(`-p${mysqlConfig.dbPassword}`);
  }

  args.push("-D", mysqlConfig.dbName, "-N", "-B", "-e", query);
  return execFileSync(mysqlBin, args, { encoding: "utf8", maxBuffer: 1024 * 1024 * 128 }).trim();
}

function queryTabRows(mysqlConfig, query) {
  const output = runMysqlQuery(mysqlConfig, query);
  if (!output) {
    return [];
  }

  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split("\t"));
}

function chunkArray(values, size) {
  const result = [];
  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size));
  }
  return result;
}

async function maybeReadLocalFile(filePath) {
  try {
    return fs.readFileSync(filePath);
  } catch {
    return null;
  }
}

async function uploadAttachmentToS3({
  attachmentId,
  attachmentMap,
  s3Client,
  s3Config,
  localUploadsRoot,
  siteUrl,
  cache,
}) {
  const numericId = parsePositiveInt(attachmentId, 0);
  if (!numericId) {
    return null;
  }

  const relativePathRaw = attachmentMap.get(numericId);
  const relativePath = sanitizePathSegment(relativePathRaw);
  if (!relativePath) {
    return null;
  }

  if (cache.has(relativePath)) {
    return cache.get(relativePath);
  }

  const localFilePath = path.join(localUploadsRoot, ...relativePath.split("/"));
  let buffer = await maybeReadLocalFile(localFilePath);
  if (!buffer) {
    const fallbackSource = buildImageOrVideoUrl(siteUrl, relativePath);
    const response = await fetch(fallbackSource);
    if (!response.ok) {
      console.warn(`WARN: Unable to fetch media for attachment ${numericId}: ${fallbackSource}`);
      return null;
    }
    buffer = Buffer.from(await response.arrayBuffer());
  }

  const mimeType = getMimeTypeFromPath(relativePath);
  const key = `${s3Config.prefix}/wp-content/uploads/${relativePath}`;
  await s3Client.send(
    new PutObjectCommand({
      Bucket: s3Config.bucket,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
    }),
  );

  const payload = {
    url: toS3PublicUrl(s3Config, relativePath),
    key,
    fileName: path.basename(relativePath),
    contentType: mimeType,
    sizeBytes: buffer.length,
    width: 0,
    height: 0,
  };
  cache.set(relativePath, payload);
  return payload;
}

async function run() {
  const projectRoot = process.cwd();
  const wpConfigPath = path.resolve(projectRoot, "..", "wp-config.php");
  if (!fs.existsSync(wpConfigPath)) {
    throw new Error(`wp-config.php not found at ${wpConfigPath}`);
  }

  const wpConfigText = fs.readFileSync(wpConfigPath, "utf8");
  const mysqlConfig = parseWpConfig(wpConfigText);
  const appConfig = loadMongoConfig(projectRoot);

  if (!appConfig.uri) {
    throw new Error("MONGODB_URI not found in .env/.env.local");
  }
  if (
    !appConfig.s3.bucket ||
    !appConfig.s3.endpoint ||
    !appConfig.s3.accessKey ||
    !appConfig.s3.secretKey
  ) {
    throw new Error("S3 credentials are required in .env.local to migrate review media.");
  }

  const s3PrefixBase = appConfig.s3.basePath ? `${appConfig.s3.basePath}/laptopex` : "laptopex";
  const s3Config = {
    bucket: appConfig.s3.bucket,
    endpoint: appConfig.s3.endpoint,
    region: appConfig.s3.region,
    prefix: sanitizePathSegment(s3PrefixBase),
  };

  const prefix = mysqlConfig.tablePrefix;
  const siteRows = queryTabRows(
    mysqlConfig,
    `SELECT HEX(option_value) FROM \`${prefix}options\` WHERE option_name='siteurl' LIMIT 1;`,
  );
  const wpSiteUrl = decodeHexValue(siteRows[0]?.[0]) || appConfig.siteUrl || "https://www.laptopex.com";

  const commentRowsRaw = queryTabRows(
    mysqlConfig,
    `
SELECT
  c.comment_ID,
  c.comment_post_ID,
  HEX(c.comment_author),
  HEX(c.comment_author_email),
  HEX(c.comment_content),
  c.comment_date_gmt,
  c.comment_approved
FROM \`${prefix}comments\` c
JOIN \`${prefix}posts\` p ON p.ID = c.comment_post_ID
WHERE p.post_type='product'
  AND p.post_status NOT IN ('trash', 'auto-draft')
  AND c.comment_type IN ('', 'review')
  AND c.comment_approved IN ('1', 'approve');
`,
  );

  if (commentRowsRaw.length === 0) {
    console.log("No approved product reviews found in WordPress.");
    return;
  }

  const comments = commentRowsRaw.map((row) => ({
    commentId: Number(row[0] || 0),
    wpProductId: Number(row[1] || 0),
    author: decodeHexValue(row[2]),
    email: decodeHexValue(row[3]),
    comment: decodeHexValue(row[4]),
    createdAt: parseDate(row[5]),
    approved: String(row[6] || "") === "1" || String(row[6] || "").toLowerCase() === "approve",
  }));

  const commentIds = comments.map((row) => row.commentId).filter(Boolean);
  const commentMetaMap = new Map();
  for (const chunk of chunkArray(commentIds, 200)) {
    const rows = queryTabRows(
      mysqlConfig,
      `
SELECT
  comment_id,
  HEX(meta_key),
  HEX(meta_value)
FROM \`${prefix}commentmeta\`
WHERE comment_id IN (${chunk.join(",")})
  AND meta_key IN ('rating', 'verified', 'ivole_c_questions', 'ivole_review_image2', 'ivole_review_video2');
`,
    );

    for (const row of rows) {
      const commentId = Number(row[0] || 0);
      const key = decodeHexValue(row[1]);
      const value = decodeHexValue(row[2]);
      if (!commentId || !key) {
        continue;
      }
      const current = commentMetaMap.get(commentId) || {};
      current[key] = value;
      commentMetaMap.set(commentId, current);
    }
  }

  const attachmentIds = new Set();
  for (const meta of commentMetaMap.values()) {
    const imageAttachmentId = parsePositiveInt(meta.ivole_review_image2, 0);
    if (imageAttachmentId) {
      attachmentIds.add(imageAttachmentId);
    }
    const videoAttachmentId = parsePositiveInt(meta.ivole_review_video2, 0);
    if (videoAttachmentId) {
      attachmentIds.add(videoAttachmentId);
    }
  }

  const attachmentMap = new Map();
  if (attachmentIds.size > 0) {
    const attachmentRowsRaw = queryTabRows(
      mysqlConfig,
      `
SELECT
  post_id,
  HEX(meta_value)
FROM \`${prefix}postmeta\`
WHERE meta_key='_wp_attached_file'
  AND post_id IN (${Array.from(attachmentIds).join(",")});
`,
    );
    for (const row of attachmentRowsRaw) {
      const attachmentId = Number(row[0] || 0);
      if (!attachmentId) {
        continue;
      }
      attachmentMap.set(attachmentId, decodeHexValue(row[1]));
    }
  }

  const mongoClient = new MongoClient(appConfig.uri, {
    serverSelectionTimeoutMS: 30000,
  });
  await mongoClient.connect();
  const db = mongoClient.db(appConfig.dbName);

  const productsCollection = db.collection("products");
  const reviewsCollection = db.collection("reviews");

  const wpProductIds = Array.from(new Set(comments.map((row) => row.wpProductId).filter(Boolean)));
  const productDocs = await productsCollection
    .find(
      { "source.wpProductId": { $in: wpProductIds } },
      { projection: { _id: 1, title: 1, slug: 1, "source.wpProductId": 1 } },
    )
    .toArray();

  const productByWpId = new Map();
  for (const product of productDocs) {
    const wpProductId = Number(product?.source?.wpProductId || 0);
    if (wpProductId) {
      productByWpId.set(wpProductId, product);
    }
  }

  const s3Client = new S3Client({
    endpoint: s3Config.endpoint,
    region: s3Config.region,
    credentials: {
      accessKeyId: appConfig.s3.accessKey,
      secretAccessKey: appConfig.s3.secretKey,
    },
  });
  const mediaCache = new Map();
  const localUploadsRoot = path.resolve(projectRoot, "..", "wp-content", "uploads");

  const dedupe = new Map();
  let skippedMissingProduct = 0;
  for (const comment of comments) {
    const product = productByWpId.get(comment.wpProductId);
    if (!product) {
      skippedMissingProduct += 1;
      continue;
    }

    const meta = commentMetaMap.get(comment.commentId) || {};
    const ratingMeta = parseRating(meta.rating);
    const questions = parseIvoleQuestions(meta.ivole_c_questions);
    const fallbackRating =
      ratingMeta || questions.condition || questions.performance || questions.battery || 5;

    const ratingProductQuality = ratingMeta || questions.condition || fallbackRating;
    const ratingService = questions.performance || ratingMeta || fallbackRating;
    const ratingDelivery = questions.battery || ratingMeta || fallbackRating;
    const ratingSupport = questions.condition || ratingMeta || fallbackRating;

    const rawEmail = normalizeEmail(comment.email);
    const email = rawEmail || `wordpress-review-${comment.commentId}@laptopex.local`;
    const name = normalizeText(comment.author) || "WordPress Customer";
    const commentText = normalizeText(comment.comment);
    const verifiedPurchase = String(meta.verified || "").trim() === "1";
    const status = comment.approved ? "approved" : "pending";

    const key = `${String(product._id)}|${email}`;
    const current = dedupe.get(key);
    const candidate = {
      productId: new ObjectId(String(product._id)),
      name,
      email,
      ratingProductQuality,
      ratingService,
      ratingDelivery,
      ratingSupport,
      ratingCondition: questions.condition || ratingProductQuality,
      ratingPerformance: questions.performance || ratingService,
      ratingBattery: questions.battery || ratingDelivery,
      averageRating: computeAverageRating({
        ratingProductQuality,
        ratingService,
        ratingDelivery,
        ratingSupport,
      }),
      experienceText: questions.experience || "",
      valueForMoneyText: questions.valueForMoney || "",
      comment: commentText,
      images: [],
      videos: [],
      verifiedPurchase,
      consent: true,
      status,
      source: {
        platform: "wordpress",
        wpCommentId: comment.commentId,
      },
      createdAt: comment.createdAt,
      updatedAt: comment.createdAt,
    };

    if (!current) {
      dedupe.set(key, candidate);
      continue;
    }

    const keepCurrent = current.createdAt >= candidate.createdAt;
    const merged = keepCurrent ? current : candidate;
    merged.images = [...current.images, ...candidate.images];
    merged.videos = [...current.videos, ...candidate.videos];
    if (!merged.experienceText && (current.experienceText || candidate.experienceText)) {
      merged.experienceText = current.experienceText || candidate.experienceText;
    }
    if (!merged.valueForMoneyText && (current.valueForMoneyText || candidate.valueForMoneyText)) {
      merged.valueForMoneyText = current.valueForMoneyText || candidate.valueForMoneyText;
    }
    dedupe.set(key, merged);
  }

  let processed = 0;
  let mediaUploads = 0;
  let upserted = 0;
  let updated = 0;

  for (const review of dedupe.values()) {
    const wpCommentId = review?.source?.wpCommentId || 0;
    const meta = commentMetaMap.get(wpCommentId) || {};
    const imageAttachmentId = parsePositiveInt(meta.ivole_review_image2, 0);
    const videoAttachmentId = parsePositiveInt(meta.ivole_review_video2, 0);

    if (imageAttachmentId) {
      const image = await uploadAttachmentToS3({
        attachmentId: imageAttachmentId,
        attachmentMap,
        s3Client,
        s3Config,
        localUploadsRoot,
        siteUrl: wpSiteUrl,
        cache: mediaCache,
      });
      if (image) {
        review.images = [image];
        mediaUploads += 1;
      }
    }

    if (videoAttachmentId) {
      const video = await uploadAttachmentToS3({
        attachmentId: videoAttachmentId,
        attachmentMap,
        s3Client,
        s3Config,
        localUploadsRoot,
        siteUrl: wpSiteUrl,
        cache: mediaCache,
      });
      if (video) {
        review.videos = [video];
        mediaUploads += 1;
      }
    }

    const payload = {
      ...review,
      images: Array.isArray(review.images) ? review.images : [],
      videos: Array.isArray(review.videos) ? review.videos : [],
    };
    const { createdAt, ...setPayload } = payload;

    const result = await reviewsCollection.updateOne(
      {
        productId: payload.productId,
        email: payload.email,
      },
      {
        $set: setPayload,
        $setOnInsert: {
          createdAt,
        },
      },
      { upsert: true },
    );

    if (result.upsertedCount > 0) {
      upserted += 1;
    } else if (result.matchedCount > 0) {
      updated += 1;
    }

    processed += 1;
    if (processed % 50 === 0) {
      console.log(`Processed reviews: ${processed}/${dedupe.size}`);
    }
  }

  await mongoClient.close();

  console.log(
    JSON.stringify(
      {
        wordpressReviewsFound: comments.length,
        mergedUniqueProductEmailReviews: dedupe.size,
        skippedMissingProduct,
        upserted,
        updated,
        mediaUploads,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("Review import failed:", error.message);
  process.exit(1);
});
