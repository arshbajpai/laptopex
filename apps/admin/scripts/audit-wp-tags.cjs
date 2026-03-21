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
  return execFileSync(mysqlBin, args, { encoding: "utf8", maxBuffer: 1024 * 1024 * 16 }).trim();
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

function decodeWpSlug(value = "") {
  const raw = String(value || "").trim();
  if (!raw) {
    return "";
  }
  if (!/%[0-9a-fA-F]{2}/.test(raw)) {
    return raw;
  }
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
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

function csvEscape(value = "") {
  const text = String(value ?? "");
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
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
  const rowsText = runMysqlQuery(
    mysqlConfig,
    `
SELECT DISTINCT
  t.term_id,
  HEX(t.name),
  HEX(t.slug)
FROM ${prefix}terms t
JOIN ${prefix}term_taxonomy tt ON tt.term_id = t.term_id
JOIN ${prefix}term_relationships tr ON tr.term_taxonomy_id = tt.term_taxonomy_id
JOIN ${prefix}posts p ON p.ID = tr.object_id
WHERE tt.taxonomy='post_tag'
  AND p.post_type='post'
  AND p.post_status NOT IN ('trash', 'auto-draft', 'inherit')
ORDER BY t.name;
`,
  );

  const wpTags = rowsText
    ? rowsText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => line.split("\t"))
        .map((cols) => ({
          termId: Number(cols[0] || 0),
          name: decodeHexValue(cols[1]),
          slug: decodeWpSlug(decodeHexValue(cols[2])),
        }))
        .filter((tag) => tag.termId > 0 && (tag.slug || tag.name))
    : [];

  const client = new MongoClient(mongoConfig.uri, { serverSelectionTimeoutMS: 30000 });
  await client.connect();
  const db = client.db(mongoConfig.dbName);
  const mongoTagSlugs = await db.collection("blogs").distinct("tagSlugs", { isDeleted: false });
  await client.close();

  const mongoSlugSet = new Set(mongoTagSlugs.filter((slug) => typeof slug === "string" && slug));

  const outputLines = [
    ["status", "wp_term_id", "wp_tag_name", "wp_tag_slug", "expected_slug", "present_in_mongo"].join(","),
  ];

  let missingCount = 0;
  wpTags.forEach((tag) => {
    const expectedSlug = slugify(tag.slug || tag.name);
    const present = expectedSlug ? mongoSlugSet.has(expectedSlug) : false;
    if (!present) {
      missingCount += 1;
    }
    outputLines.push(
      [
        present ? "ok" : "missing",
        tag.termId,
        csvEscape(tag.name),
        csvEscape(tag.slug),
        csvEscape(expectedSlug),
        present ? "yes" : "no",
      ].join(","),
    );
  });

  const reportDir = path.join(projectRoot, "reports");
  if (!fs.existsSync(reportDir)) {
    fs.mkdirSync(reportDir, { recursive: true });
  }
  const reportPath = path.join(reportDir, "wp-tag-slug-audit.csv");
  fs.writeFileSync(reportPath, outputLines.join("\n"), "utf8");

  console.log(
    JSON.stringify(
      {
        wpTags: wpTags.length,
        mongoTagSlugs: mongoSlugSet.size,
        missingCount,
        reportPath,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("WP tag audit failed:", error.message);
  process.exit(1);
});
