#!/usr/bin/env node
/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { MongoClient } = require("mongodb");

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
  };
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
  return execFileSync(mysqlBin, args, { encoding: "utf8", maxBuffer: 1024 * 1024 * 64 }).trim();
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

function slugify(value = "") {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[\u200E\u200F\uFEFF]/g, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function extractSlugFromPermalinkish(value) {
  let input = String(value || "")
    .trim()
    .replace(/[\u200E\u200F\uFEFF]/g, "");
  if (!input) {
    return "";
  }

  input = input.replace(/^https?:\/\/[^/]+/i, "");
  input = input.replace(/^\/+|\/+$/g, "");

  if (input.toLowerCase().startsWith("product/")) {
    input = input.slice("product/".length);
  }

  const parts = input.split("/").filter(Boolean);
  const tail = parts.length ? parts[parts.length - 1] : input;
  return slugify(tail);
}

async function run() {
  const projectRoot = process.cwd();
  const wpConfigPath = path.resolve(projectRoot, "..", "wp-config.php");
  if (!fs.existsSync(wpConfigPath)) {
    throw new Error(`wp-config.php not found at ${wpConfigPath}`);
  }

  const wpConfigText = fs.readFileSync(wpConfigPath, "utf8");
  const mysqlConfig = parseWpConfig(wpConfigText);
  const mongoConfig = loadMongoConfig(projectRoot);

  if (!mongoConfig.uri) {
    throw new Error("MONGODB_URI not found in .env/.env.local");
  }

  const prefix = mysqlConfig.tablePrefix;
  const wpRows = queryTabRows(
    mysqlConfig,
    `
SELECT
  ID,
  HEX(post_name),
  HEX(post_title)
FROM \`${prefix}posts\`
WHERE post_type='product'
  AND post_status NOT IN ('trash', 'auto-draft');
`,
  );

  const wpSlugById = new Map();
  for (const row of wpRows) {
    const wpId = Number(row[0] || 0);
    if (!wpId) {
      continue;
    }
    const rawPostName = decodeHexValue(row[1]);
    const postTitle = decodeHexValue(row[2]);
    const fromPostName = extractSlugFromPermalinkish(rawPostName);
    const fallback = slugify(postTitle);
    const finalSlug = fromPostName || fallback;
    if (finalSlug) {
      wpSlugById.set(wpId, finalSlug);
    }
  }

  const client = new MongoClient(mongoConfig.uri, {
    serverSelectionTimeoutMS: 30000,
  });
  await client.connect();
  const db = client.db(mongoConfig.dbName);
  const productsCollection = db.collection("products");

  const products = await productsCollection
    .find({}, { projection: { _id: 1, slug: 1, source: 1, title: 1 } })
    .toArray();

  const existingBySlug = new Map();
  for (const product of products) {
    existingBySlug.set(String(product.slug || "").trim(), String(product._id));
  }

  const updates = [];
  let missingWpMapping = 0;
  let alreadySame = 0;
  for (const product of products) {
    const wpProductId = Number(product?.source?.wpProductId || 0);
    if (!wpProductId) {
      continue;
    }

    const desiredSlug = wpSlugById.get(wpProductId);
    if (!desiredSlug) {
      missingWpMapping += 1;
      continue;
    }

    const currentSlug = String(product.slug || "").trim();
    if (currentSlug === desiredSlug) {
      alreadySame += 1;
      continue;
    }

    updates.push({
      _id: product._id,
      wpProductId,
      currentSlug,
      desiredSlug,
      title: product.title || "",
    });
  }

  const changingIds = new Set(updates.map((item) => String(item._id)));
  const conflicts = [];
  const filteredUpdates = [];
  for (const item of updates) {
    const owner = existingBySlug.get(item.desiredSlug);
    if (owner && owner !== String(item._id) && !changingIds.has(owner)) {
      conflicts.push({
        wpProductId: item.wpProductId,
        desiredSlug: item.desiredSlug,
      });
      continue;
    }
    filteredUpdates.push(item);
  }

  const tmpSuffix = Date.now().toString(36);
  for (const item of filteredUpdates) {
    await productsCollection.updateOne(
      { _id: item._id },
      {
        $set: {
          slug: `tmp-wp-${item.wpProductId}-${tmpSuffix}`,
          updatedAt: new Date(),
        },
      },
    );
  }

  let updated = 0;
  let failed = 0;
  for (const item of filteredUpdates) {
    try {
      await productsCollection.updateOne(
        { _id: item._id },
        {
          $set: {
            slug: item.desiredSlug,
            updatedAt: new Date(),
          },
        },
      );
      updated += 1;
    } catch (error) {
      failed += 1;
      console.warn(
        `WARN: Failed slug update for wpProductId=${item.wpProductId}, desired=${item.desiredSlug}: ${error.message}`,
      );
    }
  }

  await client.close();

  console.log(
    JSON.stringify(
      {
        wordpressProductsWithSlug: wpSlugById.size,
        totalMongoProducts: products.length,
        alreadySame,
        missingWpMapping,
        updatesPlanned: updates.length,
        skippedConflicts: conflicts.length,
        updated,
        failed,
      },
      null,
      2,
    ),
  );

  if (conflicts.length > 0) {
    console.log("Conflicts:");
    for (const item of conflicts.slice(0, 20)) {
      console.log(`- wpProductId=${item.wpProductId}, slug=${item.desiredSlug}`);
    }
  }
}

run().catch((error) => {
  console.error("Slug sync failed:", error.message);
  process.exit(1);
});

