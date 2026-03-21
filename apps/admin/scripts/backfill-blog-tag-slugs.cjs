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

function loadMongoConfig(projectRoot) {
  const env = {
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env"))),
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env.local"))),
  };

  return {
    uri: env.MONGODB_URI || "",
    dbName: env.MONGODB_DB || "laptopex",
  };
}

function slugify(value = "") {
  return value
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function buildTagSlugs(tags = []) {
  const seen = new Set();
  const slugs = [];
  tags.forEach((tag) => {
    const slug = slugify(String(tag || "").trim());
    if (!slug || seen.has(slug)) {
      return;
    }
    seen.add(slug);
    slugs.push(slug);
  });
  return slugs;
}

async function run() {
  const projectRoot = process.cwd();
  const mongoConfig = loadMongoConfig(projectRoot);

  if (!mongoConfig.uri) {
    throw new Error("MONGODB_URI not found in .env/.env.local");
  }

  const client = new MongoClient(mongoConfig.uri, {
    serverSelectionTimeoutMS: 30000,
  });
  await client.connect();

  const db = client.db(mongoConfig.dbName);
  const blogsCollection = db.collection("blogs");

  const cursor = blogsCollection.find({}, { projection: { _id: 1, tags: 1, tagSlugs: 1 } });
  const bulkOps = [];
  let updated = 0;
  let checked = 0;

  while (await cursor.hasNext()) {
    const blog = await cursor.next();
    checked += 1;

    const tags = Array.isArray(blog?.tags) ? blog.tags : [];
    const nextTagSlugs = buildTagSlugs(tags);
    const currentTagSlugs = Array.isArray(blog?.tagSlugs) ? blog.tagSlugs : [];

    const needsUpdate =
      nextTagSlugs.length !== currentTagSlugs.length ||
      nextTagSlugs.some((slug, index) => slug !== currentTagSlugs[index]);

    if (needsUpdate) {
      bulkOps.push({
        updateOne: {
          filter: { _id: blog._id },
          update: { $set: { tagSlugs: nextTagSlugs } },
        },
      });
      updated += 1;
    }

    if (bulkOps.length >= 500) {
      await blogsCollection.bulkWrite(bulkOps);
      bulkOps.length = 0;
    }
  }

  if (bulkOps.length > 0) {
    await blogsCollection.bulkWrite(bulkOps);
  }

  await client.close();

  console.log(
    JSON.stringify(
      {
        checked,
        updated,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("Tag slug backfill failed:", error.message);
  process.exit(1);
});
