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
  return execFileSync(mysqlBin, args, { encoding: "utf8" }).trim();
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
  return value
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function mapProductAttributeKey(taxonomyName) {
  const clean = taxonomyName.replace(/^pa_/, "").toLowerCase();

  if (clean.includes("processor") || clean === "cpu") {
    return "processor";
  }
  if (clean === "ram" || clean.includes("memory")) {
    return "ram";
  }
  if (clean.includes("storage") || clean.includes("ssd") || clean.includes("hdd")) {
    return "storage";
  }
  if (clean.includes("screen")) {
    return "screenSize";
  }
  if (clean.includes("generation") || clean === "gen") {
    return "generation";
  }

  return "custom";
}

function shouldUseInFilter(attributeKey) {
  return ["processor", "ram", "storage", "screenSize", "generation"].includes(attributeKey);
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

  console.log("Checking Attribute model fields...");
  const attributeModelPath = path.join(projectRoot, "models", "Attribute.js");
  const modelText = fs.readFileSync(attributeModelPath, "utf8");
  const requiredFields = [
    "name",
    "slug",
    "productAttributeKey",
    "source",
    "wpTaxonomy",
    "terms",
    "isActive",
    "isDeleted",
    "timestamps",
  ];
  const missing = requiredFields.filter((field) => !modelText.includes(field));
  if (missing.length > 0) {
    throw new Error(`Attribute model missing fields: ${missing.join(", ")}`);
  }
  console.log("Attribute model fields verified.");

  const prefix = mysqlConfig.tablePrefix;
  const attributeRowsRaw = queryTabRows(
    mysqlConfig,
    `
SELECT
  attribute_id,
  HEX(attribute_name),
  HEX(attribute_label),
  attribute_orderby,
  attribute_public
FROM \`${prefix}woocommerce_attribute_taxonomies\`
ORDER BY attribute_id;
`,
  );

  if (attributeRowsRaw.length === 0) {
    console.log("No WooCommerce attributes found.");
    return;
  }

  const attributes = attributeRowsRaw.map((row) => {
    const attributeName = decodeHexValue(row[1]);
    const taxonomy = `pa_${attributeName}`;
    return {
      wpAttributeId: Number(row[0] || 0),
      attributeName,
      taxonomy,
      name: decodeHexValue(row[2]) || attributeName,
      sortOrder: Number(row[3] || 0),
      isPublic: String(row[4] || "1") === "1",
    };
  });

  const taxonomies = attributes.map((attribute) => `'${attribute.taxonomy.replace(/'/g, "''")}'`);
  const termsRaw = queryTabRows(
    mysqlConfig,
    `
SELECT
  HEX(tt.taxonomy),
  t.term_id,
  HEX(t.name),
  HEX(t.slug)
FROM \`${prefix}terms\` t
JOIN \`${prefix}term_taxonomy\` tt ON t.term_id = tt.term_id
WHERE tt.taxonomy IN (${taxonomies.join(",")})
ORDER BY tt.taxonomy, t.term_id;
`,
  );

  const termsByTaxonomy = new Map();
  for (const row of termsRaw) {
    const taxonomy = decodeHexValue(row[0]);
    if (!taxonomy) {
      continue;
    }

    const current = termsByTaxonomy.get(taxonomy) || [];
    const termName = decodeHexValue(row[2]);
    const termSlug = slugify(decodeHexValue(row[3]) || termName);
    if (!termName || !termSlug) {
      continue;
    }

    current.push({
      name: termName,
      slug: termSlug,
      source: {
        wpTermId: Number(row[1] || 0),
      },
    });
    termsByTaxonomy.set(taxonomy, current);
  }

  const client = new MongoClient(mongoConfig.uri, {
    serverSelectionTimeoutMS: 30000,
  });
  await client.connect();
  const db = client.db(mongoConfig.dbName);
  const collection = db.collection("attributes");

  let created = 0;
  let updated = 0;
  let importedTermCount = 0;
  const now = new Date();

  for (const attribute of attributes) {
    const terms = termsByTaxonomy.get(attribute.taxonomy) || [];
    importedTermCount += terms.length;
    const mappedKey = mapProductAttributeKey(attribute.taxonomy);

    const payload = {
      name: attribute.name,
      slug: slugify(attribute.attributeName || attribute.name),
      description: "",
      productAttributeKey: mappedKey,
      source: {
        platform: "wordpress",
        wpAttributeId: attribute.wpAttributeId,
        wpTaxonomy: attribute.taxonomy,
      },
      terms,
      sortOrder: Number.isFinite(attribute.sortOrder) ? attribute.sortOrder : 0,
      useInFilter: shouldUseInFilter(mappedKey),
      isActive: true,
      isDeleted: false,
      updatedAt: now,
    };

    const result = await collection.updateOne(
      { "source.wpTaxonomy": attribute.taxonomy },
      {
        $set: payload,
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

  await client.close();

  console.log(
    JSON.stringify(
      {
        importedAttributesFromWordpress: attributes.length,
        importedTermsFromWordpress: importedTermCount,
        created,
        updated,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("Attribute import failed:", error.message);
  process.exit(1);
});
