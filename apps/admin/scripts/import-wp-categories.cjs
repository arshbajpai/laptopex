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

function runMysqlQuery(mysqlConfig, query) {
  const mysqlBin =
    process.env.MYSQL_BIN ||
    "C:\\xampp\\mysql\\bin\\mysql.exe";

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

  return execFileSync(mysqlBin, args, { encoding: "utf8" }).trim();
}

function queryJsonRows(mysqlConfig, query) {
  const output = runMysqlQuery(mysqlConfig, query);
  if (!output) {
    return [];
  }

  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line));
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

function normalizeSiteUrl(siteUrl) {
  return (siteUrl || "").replace(/\/+$/, "");
}

function buildImageUrl(siteUrl, attachedFile) {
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

function parseSeoIndex(robotsValue) {
  if (!robotsValue) {
    return true;
  }

  const raw = String(robotsValue).toLowerCase();
  if (raw.includes("noindex")) {
    return false;
  }

  return true;
}

async function run() {
  const projectRoot = process.cwd();
  const wpConfigPath = path.resolve(projectRoot, "..", "wp-config.php");
  const env = {
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env"))),
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env.local"))),
  };
  const fallbackSiteUrl = normalizeSiteUrl(
    env.WORDPRESS_SITE_URL ||
      env.NEXT_PUBLIC_SITE_URL ||
      env.SITE_URL ||
      "https://www.laptopex.com",
  );

  if (!fs.existsSync(wpConfigPath)) {
    throw new Error(`wp-config.php not found at ${wpConfigPath}`);
  }

  const wpConfigText = fs.readFileSync(wpConfigPath, "utf8");
  const mysqlConfig = parseWpConfig(wpConfigText);
  const mongoConfig = loadMongoConfig(projectRoot);

  if (!mongoConfig.uri) {
    throw new Error("MONGODB_URI not found in .env/.env.local");
  }

  console.log("Checking Category fields in model...");
  const categoryModelPath = path.join(projectRoot, "models", "Category.js");
  const seoConstantsPath = path.join(projectRoot, "config", "model-constants.js");
  const categoryModelText = fs.readFileSync(categoryModelPath, "utf8");
  const seoConstantsText = fs.readFileSync(seoConstantsPath, "utf8");
  const requiredFields = [
    "name",
    "slug",
    "description",
    "parentId",
    "image",
    "isActive",
    "isFeatured",
    "isDeleted",
    "seo",
    "timestamps",
  ];
  const missing = requiredFields.filter((field) => !categoryModelText.includes(field));
  const seoMissing = ["metaTitle", "metaDescription", "canonical", "index"].filter(
    (field) => !seoConstantsText.includes(field),
  );
  if (missing.length > 0) {
    throw new Error(`Category model missing fields: ${missing.join(", ")}`);
  }
  if (seoMissing.length > 0) {
    throw new Error(`SEO field config missing: ${seoMissing.join(", ")}`);
  }
  console.log("Category model fields verified.");

  const prefix = mysqlConfig.tablePrefix;

  const siteRows = queryJsonRows(
    mysqlConfig,
    `SELECT JSON_OBJECT('siteurl', option_value) FROM \`${prefix}options\` WHERE option_name='siteurl' LIMIT 1;`,
  );
  const siteUrl = normalizeSiteUrl(siteRows[0]?.siteurl || fallbackSiteUrl);

  const categoryRawRows = queryTabRows(
    mysqlConfig,
    `
SELECT
  t.term_id,
  HEX(t.name),
  HEX(t.slug),
  tt.parent,
  HEX(tt.description),
  HEX(MAX(CASE WHEN tm.meta_key='rank_math_title' THEN tm.meta_value END)),
  HEX(MAX(CASE WHEN tm.meta_key='rank_math_description' THEN tm.meta_value END)),
  HEX(MAX(CASE WHEN tm.meta_key='rank_math_canonical_url' THEN tm.meta_value END)),
  HEX(MAX(CASE WHEN tm.meta_key='rank_math_robots' THEN tm.meta_value END)),
  HEX(MAX(CASE WHEN tm.meta_key='thumbnail_id' THEN tm.meta_value END))
FROM \`${prefix}terms\` t
JOIN \`${prefix}term_taxonomy\` tt ON t.term_id = tt.term_id
LEFT JOIN \`${prefix}termmeta\` tm ON tm.term_id = t.term_id
WHERE tt.taxonomy='product_cat'
GROUP BY t.term_id, t.name, t.slug, tt.parent, tt.description
ORDER BY t.term_id;
`,
  );

  const categoryRows = categoryRawRows.map((row) => ({
    term_id: Number(row[0] || 0),
    name: decodeHexValue(row[1]),
    slug: decodeHexValue(row[2]),
    parent: Number(row[3] || 0),
    description: decodeHexValue(row[4]),
    seo_title: decodeHexValue(row[5]),
    seo_description: decodeHexValue(row[6]),
    seo_canonical: decodeHexValue(row[7]),
    seo_robots: decodeHexValue(row[8]),
    thumbnail_id: decodeHexValue(row[9]),
  }));

  if (categoryRows.length === 0) {
    console.log("No WooCommerce product categories found.");
    return;
  }

  const thumbIds = [
    ...new Set(
      categoryRows
        .map((row) => Number(row.thumbnail_id || 0))
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  ];

  const imageByThumbId = new Map();
  if (thumbIds.length > 0) {
    const attachmentRows = queryJsonRows(
      mysqlConfig,
      `
SELECT JSON_OBJECT('post_id', post_id, 'file', meta_value)
FROM \`${prefix}postmeta\`
WHERE meta_key='_wp_attached_file'
AND post_id IN (${thumbIds.join(",")});
`,
    );
    for (const row of attachmentRows) {
      imageByThumbId.set(Number(row.post_id), row.file || "");
    }
  }

  const client = new MongoClient(mongoConfig.uri, {
    serverSelectionTimeoutMS: 30000,
  });
  await client.connect();

  const db = client.db(mongoConfig.dbName);
  const categoriesCollection = db.collection("categories");

  const termIdToSlug = new Map();
  for (const row of categoryRows) {
    termIdToSlug.set(Number(row.term_id), row.slug);
  }

  let created = 0;
  let updated = 0;
  const now = new Date();

  for (const row of categoryRows) {
    const thumbnailId = Number(row.thumbnail_id || 0);
    const image = buildImageUrl(siteUrl, imageByThumbId.get(thumbnailId));

    const doc = {
      name: row.name || "",
      slug: row.slug || "",
      description: row.description || "",
      parentId: null,
      image,
      isActive: true,
      isFeatured: false,
      isDeleted: false,
      seo: {
        metaTitle: row.seo_title || "",
        metaDescription: row.seo_description || "",
        canonical: row.seo_canonical || "",
        index: parseSeoIndex(row.seo_robots),
      },
      updatedAt: now,
    };

    const result = await categoriesCollection.updateOne(
      { slug: doc.slug },
      {
        $set: doc,
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );

    if (result.upsertedCount > 0) {
      created += 1;
    } else if (result.matchedCount > 0) {
      updated += 1;
    }
  }

  const allSlugs = categoryRows.map((row) => row.slug);
  const importedRows = await categoriesCollection
    .find(
      { slug: { $in: allSlugs } },
      { projection: { _id: 1, slug: 1 } },
    )
    .toArray();

  const slugToObjectId = new Map(importedRows.map((row) => [row.slug, row._id]));
  let parentLinksUpdated = 0;

  for (const row of categoryRows) {
    const childId = slugToObjectId.get(row.slug);
    const parentTermId = Number(row.parent || 0);
    if (!childId || !parentTermId) {
      continue;
    }

    const parentSlug = termIdToSlug.get(parentTermId);
    const parentId = parentSlug ? slugToObjectId.get(parentSlug) : null;
    if (!parentId) {
      continue;
    }

    await categoriesCollection.updateOne(
      { _id: childId },
      { $set: { parentId, updatedAt: now } },
    );
    parentLinksUpdated += 1;
  }

  await client.close();

  console.log(
    JSON.stringify(
      {
        importedFromWordpress: categoryRows.length,
        created,
        updated,
        parentLinksUpdated,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("Import failed:", error.message);
  process.exit(1);
});
