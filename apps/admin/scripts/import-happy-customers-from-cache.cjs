/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

function readIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
    return "";
  }
  return fs.readFileSync(filePath, "utf8");
}

function parseEnvText(text) {
  const result = {};
  const lines = text.split(/\r?\n/);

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

function normalizeText(value, maxLength = 500) {
  const normalized = String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return normalized.slice(0, maxLength).trim();
}

function buildAltText(caption) {
  const cleanCaption = normalizeText(caption, 220);
  return cleanCaption || "Happy customer with LaptopEx refurbished laptop";
}

async function run() {
  const projectRoot = process.cwd();
  const env = {
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env"))),
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env.local"))),
  };

  const mongoUri = env.MONGODB_URI || "";
  const dbName = env.MONGODB_DB || "laptopex";
  if (!mongoUri) {
    throw new Error("MONGODB_URI not found in .env/.env.local");
  }

  const cachePath = path.join(projectRoot, "content", "instagram-feed-cache.json");
  if (!fs.existsSync(cachePath)) {
    throw new Error("content/instagram-feed-cache.json not found.");
  }

  const raw = fs.readFileSync(cachePath, "utf8");
  const parsed = JSON.parse(raw);
  const items = Array.isArray(parsed?.items) ? parsed.items : [];
  if (items.length === 0) {
    console.log(
      JSON.stringify(
        {
          imported: 0,
          skipped: 0,
          reason: "No cache items found.",
        },
        null,
        2,
      ),
    );
    return;
  }

  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 30000 });
  await client.connect();

  const db = client.db(dbName);
  const collection = db.collection("customer_feeds");

  const maxDoc = await collection.find({}).sort({ displayOrder: -1 }).limit(1).toArray();
  let nextDisplayOrder = Number(maxDoc?.[0]?.displayOrder) || 0;

  let imported = 0;
  let skipped = 0;
  for (const item of items) {
    const imagePath = normalizeText(item?.imageUrl, 1200);
    if (!imagePath) {
      skipped += 1;
      continue;
    }

    const existing = await collection.findOne({ imagePath });
    if (existing) {
      skipped += 1;
      continue;
    }

    nextDisplayOrder += 1;
    const caption = normalizeText(item?.caption, 500);
    const instagramUrl = normalizeText(item?.permalink, 600);
    const timestamp = normalizeText(item?.timestamp, 60);
    const createdAt = timestamp ? new Date(timestamp) : new Date();
    const safeCreatedAt = Number.isNaN(createdAt.getTime()) ? new Date() : createdAt;

    await collection.insertOne({
      imagePath,
      imageKey: "",
      thumbnailPath: imagePath,
      thumbnailKey: "",
      imageWidth: 560,
      imageHeight: 560,
      thumbnailWidth: 560,
      thumbnailHeight: 560,
      instagramUrl,
      customerName: "",
      city: "",
      laptopModel: "",
      caption,
      altText: buildAltText(caption),
      displayOrder: nextDisplayOrder,
      status: "active",
      createdBy: null,
      updatedBy: null,
      createdAt: safeCreatedAt,
      updatedAt: new Date(),
    });
    imported += 1;
  }

  await client.close();

  console.log(
    JSON.stringify(
      {
        imported,
        skipped,
        totalCacheItems: items.length,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("Import happy customers from cache failed:", error.message);
  process.exit(1);
});
