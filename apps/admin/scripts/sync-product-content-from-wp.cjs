#!/usr/bin/env node
/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { MongoClient } = require("mongodb");

const DEFAULT_USP_TITLE = "Reliable Services, Satisfaction Guaranteed!";
const DEFAULT_USP_SERVICES = [
  "1 Year Warranty",
  "20 Days Return or Replacement",
  "Pay After Delivery",
  "All Over India Service Centers",
];
const DEFAULT_HIGHLIGHTS = [
  {
    title: "3 Year Warranty",
    image: "/images/product-badges/3-year-warranty.webp",
    description: "",
  },
  {
    title: "Imported Business Laptop",
    image: "/images/product-badges/imported-commercial-laptop.webp",
    description: "",
  },
  {
    title: "20 Days Return / Replacement",
    image: "/images/product-badges/20-days-return-replacement.webp",
    description: "",
  },
];
const OPERATING_SYSTEM_FALLBACK = "Windows 10 Pro";
const SAMPLE_MODEL_TOKEN = "e7470";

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

function loadEnv(projectRoot) {
  const env = {
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env"))),
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env.local"))),
  };
  return env;
}

function loadMongoConfig(env) {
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
  return execFileSync(mysqlBin, args, {
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 64,
  }).trim();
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

function normalizeText(value) {
  return String(value || "").trim();
}

function toPlainText(value) {
  return normalizeText(value)
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanSentence(value, max = 420) {
  const plain = toPlainText(value);
  if (!plain) {
    return "";
  }
  if (plain.length <= max) {
    return plain;
  }
  return `${plain.slice(0, max).trim()}...`;
}

function hasSampleLeak(value, productTitleLower) {
  const text = toPlainText(value).toLowerCase();
  if (!text) {
    return false;
  }
  if (!text.includes(SAMPLE_MODEL_TOKEN)) {
    return false;
  }
  return !productTitleLower.includes(SAMPLE_MODEL_TOKEN);
}

function isMeaningful(value, min = 24) {
  return toPlainText(value).length >= min;
}

function titleCase(value) {
  return normalizeText(value)
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function firstValue(values) {
  if (!Array.isArray(values)) {
    return "";
  }
  return normalizeText(values[0]);
}

function extractAttributeMap(product) {
  const map = new Map();
  const add = (code, value) => {
    const key = normalizeText(code).toLowerCase();
    const normalizedValue = normalizeText(value);
    if (!key || !normalizedValue || map.has(key)) {
      return;
    }
    map.set(key, normalizedValue);
  };

  const listRows = []
    .concat(Array.isArray(product?.productAttributes) ? product.productAttributes : [])
    .concat(Array.isArray(product?.specificationAttributes) ? product.specificationAttributes : []);
  listRows.forEach((item) => {
    add(item?.code, item?.value);
    add(item?.name, item?.value);
  });

  const legacy = product?.attributes || {};
  add("processor", legacy.processor);
  add("ram", legacy.ram);
  add("storage", legacy.storage);
  add("ssd", legacy.storage);
  add("display_size", legacy.screenSize);
  add("screen_size", legacy.screenSize);
  add("generation", legacy.generation);

  const variantRows = Array.isArray(product?.variantAttributes) ? product.variantAttributes : [];
  variantRows.forEach((item) => {
    const value = firstValue(item?.values);
    add(item?.code, value);
    add(item?.name, value);
  });

  return map;
}

function resolveSpec(product) {
  const map = extractAttributeMap(product);
  const title = normalizeText(product?.title);
  const lowerTitle = title.toLowerCase();
  const brand = normalizeText(product?.brand) || (lowerTitle.startsWith("dell") ? "Dell" : "");

  const processor =
    map.get("processor") ||
    map.get("cpu") ||
    (/\bi[3579]\b/i.test(title) ? title.match(/\bi[3579]\b/i)[0].toUpperCase() : "");
  const ram = map.get("ram");
  const storage = map.get("ssd") || map.get("storage");
  const display = map.get("display_size") || map.get("screen_size");
  const generation = map.get("generation");
  const condition = map.get("condition") || "Refurbished";
  const warranty = map.get("warranty") || "1 Year";
  const os =
    map.get("operating_system") ||
    map.get("os") ||
    map.get("system") ||
    OPERATING_SYSTEM_FALLBACK;

  const modelFromTitle = title
    .replace(/\b(refurbished|second hand|2nd hand|used|laptop)\b/gi, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    title,
    lowerTitle,
    brand: brand || "Business",
    modelName: modelFromTitle || title,
    processor,
    ram,
    storage,
    display,
    generation,
    condition,
    warranty,
    os,
  };
}

function generateShortDescription(spec) {
  const chunks = [];
  if (spec.processor) chunks.push(spec.processor);
  if (spec.ram) chunks.push(spec.ram);
  if (spec.storage) chunks.push(spec.storage);
  if (spec.display) chunks.push(spec.display);

  const config = chunks.length > 0 ? ` with ${chunks.join(", ")}` : "";
  return `${spec.modelName} is a ${spec.condition.toLowerCase()} business laptop${config}. It is checked for stable daily office use and comes with ${spec.warranty.toLowerCase()} support.`;
}

function generateIntroDescription(spec) {
  const parts = [];
  if (spec.processor) parts.push(`a ${spec.processor} processor`);
  if (spec.ram) parts.push(`${spec.ram} memory`);
  if (spec.storage) parts.push(`${spec.storage} storage`);
  if (spec.display) parts.push(`${spec.display} display`);
  const summary = parts.length > 0 ? parts.join(", ") : "balanced office-ready hardware";

  return `${spec.modelName} is prepared for practical office workload with ${summary}. This ${spec.condition.toLowerCase()} unit is tested by our team before dispatch, and it includes ${spec.warranty.toLowerCase()} coverage for peace of mind.`;
}

function buildAboutFeatures(spec) {
  return [
    { label: "Processor", value: spec.processor || "As per selected configuration" },
    { label: "Memory", value: spec.ram || "As per selected configuration" },
    { label: "Storage", value: spec.storage || "As per selected configuration" },
    { label: "Display", value: spec.display || "As per selected configuration" },
    { label: "Operating System", value: spec.os || OPERATING_SYSTEM_FALLBACK },
  ];
}

function buildDetailedBoxes(spec) {
  const headline = spec.modelName || "This laptop";
  return [
    {
      label: "Key Features",
      fields: [
        {
          title: "Processor",
          value: spec.processor
            ? `${headline} uses ${spec.processor}, suitable for daily business tasks and smooth multitasking.`
            : `${headline} is configured for dependable day-to-day office work.`,
        },
        {
          title: "Memory",
          value: spec.ram
            ? `${spec.ram} memory helps with browser, spreadsheets, video calls, and standard work tools.`
            : "Memory is set according to selected configuration for regular office workflow.",
        },
        {
          title: "Storage",
          value: spec.storage
            ? `${spec.storage} keeps startup and file access responsive for routine usage.`
            : "Storage is selected per configuration and checked before dispatch.",
        },
        {
          title: "Display",
          value: spec.display
            ? `${spec.display} screen size offers comfortable viewing for work and meetings.`
            : "Display is tuned for regular productivity and reading comfort.",
        },
      ],
    },
    {
      label: "Build & Condition",
      fields: [
        {
          title: "Condition",
          value: `${headline} is delivered in ${spec.condition.toLowerCase()} condition after functional quality checks.`,
        },
        {
          title: "Generation",
          value: spec.generation
            ? `${spec.generation} generation platform offers reliable performance for office operations.`
            : "Generation varies by selected model variant and is listed in product specifications.",
        },
      ],
    },
    {
      label: "Support & Assurance",
      fields: [
        {
          title: "Warranty",
          value: `${spec.warranty} warranty support is included with this laptop.`,
        },
        {
          title: "After-Sales Support",
          value: "Our team is available for service guidance and post-purchase support across India.",
        },
      ],
    },
  ];
}

function patchServices(existing) {
  const rows = Array.isArray(existing)
    ? existing.map((item) => normalizeText(item)).filter(Boolean)
    : [];
  if (rows.length >= 3) {
    return rows;
  }
  return [...DEFAULT_USP_SERVICES];
}

async function getWordpressContentMapFromRest(siteUrl) {
  const map = new Map();
  const baseUrl = String(siteUrl || "").replace(/\/+$/, "");
  const fallbackUrl = "https://www.laptopex.com";
  const base = baseUrl || fallbackUrl;

  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const url = `${base}/wp-json/wp/v2/product?per_page=100&page=${page}&_fields=id,title,excerpt,content`;
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`WP REST fetch failed with status ${response.status} at page ${page}`);
    }

    const rows = await response.json();
    const pagesHeader = Number(response.headers.get("x-wp-totalpages") || "1");
    if (Number.isFinite(pagesHeader) && pagesHeader > 0) {
      totalPages = pagesHeader;
    }

    (Array.isArray(rows) ? rows : []).forEach((item) => {
      const id = Number(item?.id || 0);
      if (!id) return;
      map.set(id, {
        title: toPlainText(item?.title?.rendered || ""),
        excerpt: item?.excerpt?.rendered || "",
        content: item?.content?.rendered || "",
      });
    });

    page += 1;
  }

  return map;
}

function getWordpressContentMapFromMysql(mysqlConfig) {
  const prefix = mysqlConfig.tablePrefix;
  const rows = queryTabRows(
    mysqlConfig,
    `
SELECT
  ID,
  HEX(post_title),
  HEX(post_excerpt),
  HEX(post_content)
FROM \`${prefix}posts\`
WHERE post_type='product'
  AND post_status NOT IN ('trash', 'auto-draft');
`,
  );

  const map = new Map();
  rows.forEach((row) => {
    const id = Number(row[0] || 0);
    if (!id) return;
    map.set(id, {
      title: decodeHexValue(row[1]),
      excerpt: decodeHexValue(row[2]),
      content: decodeHexValue(row[3]),
    });
  });
  return map;
}

function buildUpdatedContent(product, wpContent) {
  const spec = resolveSpec(product);
  const lowerTitle = spec.lowerTitle;

  const currentShort = normalizeText(product?.shortDescription);
  const currentIntroTitle = normalizeText(product?.detailedDescription?.introTitle);
  const currentIntroDescription = normalizeText(product?.detailedDescription?.introDescription);
  const currentBoxes = Array.isArray(product?.detailedDescription?.boxes)
    ? product.detailedDescription.boxes
    : [];
  const currentAboutFeatures = Array.isArray(product?.aboutProduct?.features)
    ? product.aboutProduct.features
    : [];

  const wpExcerpt = cleanSentence(wpContent?.excerpt, 300);
  const wpContentSnippet = cleanSentence(wpContent?.content, 460);

  const needsShort =
    !isMeaningful(currentShort) || hasSampleLeak(currentShort, lowerTitle);
  const nextShort = needsShort
    ? (isMeaningful(wpExcerpt) ? wpExcerpt : generateShortDescription(spec))
    : currentShort;

  const needsIntroTitle =
    !isMeaningful(currentIntroTitle, 8) || hasSampleLeak(currentIntroTitle, lowerTitle);
  const nextIntroTitle = needsIntroTitle ? spec.title : currentIntroTitle;

  const needsIntroDescription =
    !isMeaningful(currentIntroDescription) || hasSampleLeak(currentIntroDescription, lowerTitle);
  const nextIntroDescription = needsIntroDescription
    ? (isMeaningful(wpExcerpt) ? wpExcerpt : isMeaningful(wpContentSnippet) ? wpContentSnippet : generateIntroDescription(spec))
    : currentIntroDescription;

  const hasLeakyAbout = currentAboutFeatures.some(
    (item) => hasSampleLeak(item?.value, lowerTitle) || hasSampleLeak(item?.label, lowerTitle),
  );
  const aboutIsSparse = currentAboutFeatures.length === 0 || currentAboutFeatures.some((item) => !isMeaningful(item?.value, 3));
  const nextAboutFeatures = hasLeakyAbout || aboutIsSparse
    ? buildAboutFeatures(spec)
    : currentAboutFeatures;

  const hasLeakyBoxes = currentBoxes.some((box) => {
    if (hasSampleLeak(box?.label, lowerTitle)) return true;
    const fields = Array.isArray(box?.fields) ? box.fields : [];
    return fields.some((field) => hasSampleLeak(field?.title, lowerTitle) || hasSampleLeak(field?.value, lowerTitle));
  });
  const boxesSparse =
    currentBoxes.length === 0 ||
    currentBoxes.every((box) => {
      const fields = Array.isArray(box?.fields) ? box.fields : [];
      return fields.length === 0 || fields.every((field) => !isMeaningful(field?.value, 10));
    });
  const nextBoxes = hasLeakyBoxes || boxesSparse ? buildDetailedBoxes(spec) : currentBoxes;

  const next = {
    shortDescription: nextShort,
    usp: {
      showOnProductPage: product?.usp?.showOnProductPage !== false,
      title: normalizeText(product?.usp?.title) || DEFAULT_USP_TITLE,
      services: patchServices(product?.usp?.services),
    },
    aboutProduct: {
      showOnProductPage: product?.aboutProduct?.showOnProductPage !== false,
      title: normalizeText(product?.aboutProduct?.title) || "About This Item",
      features: nextAboutFeatures,
    },
    productHighlights: {
      showOnProductPage: product?.productHighlights?.showOnProductPage !== false,
      title: normalizeText(product?.productHighlights?.title) || "Product Highlights",
      cards:
        Array.isArray(product?.productHighlights?.cards) && product.productHighlights.cards.length > 0
          ? product.productHighlights.cards
          : DEFAULT_HIGHLIGHTS,
    },
    detailedDescription: {
      showOnProductPage: product?.detailedDescription?.showOnProductPage !== false,
      title: normalizeText(product?.detailedDescription?.title) || "Detailed Description",
      introTitle: nextIntroTitle,
      introDescription: nextIntroDescription,
      boxes: nextBoxes,
    },
    otherProductLink: {
      showOnProductPage: product?.otherProductLink?.showOnProductPage !== false,
      title:
        normalizeText(product?.otherProductLink?.title) || "Explore the Other Price Options for",
      text:
        normalizeText(product?.otherProductLink?.text) ||
        titleCase(spec.modelName.replace(/\([^)]*\)/g, "").trim()),
      url: normalizeText(product?.otherProductLink?.url),
    },
  };

  const currentComparable = {
    shortDescription: currentShort,
    usp: {
      showOnProductPage: product?.usp?.showOnProductPage !== false,
      title: normalizeText(product?.usp?.title) || DEFAULT_USP_TITLE,
      services: patchServices(product?.usp?.services),
    },
    aboutProduct: {
      showOnProductPage: product?.aboutProduct?.showOnProductPage !== false,
      title: normalizeText(product?.aboutProduct?.title) || "About This Item",
      features: currentAboutFeatures,
    },
    productHighlights: {
      showOnProductPage: product?.productHighlights?.showOnProductPage !== false,
      title: normalizeText(product?.productHighlights?.title) || "Product Highlights",
      cards:
        Array.isArray(product?.productHighlights?.cards) && product.productHighlights.cards.length > 0
          ? product.productHighlights.cards
          : DEFAULT_HIGHLIGHTS,
    },
    detailedDescription: {
      showOnProductPage: product?.detailedDescription?.showOnProductPage !== false,
      title: normalizeText(product?.detailedDescription?.title) || "Detailed Description",
      introTitle: currentIntroTitle,
      introDescription: currentIntroDescription,
      boxes: currentBoxes,
    },
    otherProductLink: {
      showOnProductPage: product?.otherProductLink?.showOnProductPage !== false,
      title:
        normalizeText(product?.otherProductLink?.title) || "Explore the Other Price Options for",
      text: normalizeText(product?.otherProductLink?.text),
      url: normalizeText(product?.otherProductLink?.url),
    },
  };

  return {
    next,
    changed: JSON.stringify(currentComparable) !== JSON.stringify(next),
  };
}

async function run() {
  const projectRoot = process.cwd();
  const dryRun = process.argv.includes("--dry-run");
  const env = loadEnv(projectRoot);
  const wpConfigPath = path.resolve(projectRoot, "..", "wp-config.php");

  if (!fs.existsSync(wpConfigPath)) {
    throw new Error(`wp-config.php not found at ${wpConfigPath}`);
  }

  const wpConfigText = fs.readFileSync(wpConfigPath, "utf8");
  const mysqlConfig = parseWpConfig(wpConfigText);
  const mongoConfig = loadMongoConfig(env);

  if (!mongoConfig.uri) {
    throw new Error("MONGODB_URI not found in .env/.env.local");
  }

  let wpContentById = new Map();
  let wpSource = "mysql";
  try {
    wpContentById = getWordpressContentMapFromMysql(mysqlConfig);
  } catch (error) {
    wpSource = "rest";
    wpContentById = await getWordpressContentMapFromRest(env.WORDPRESS_SITE_URL);
    console.warn(`MySQL unavailable, using WP REST source. Reason: ${error.message}`);
  }
  const client = new MongoClient(mongoConfig.uri, { serverSelectionTimeoutMS: 30000 });
  await client.connect();
  const db = client.db(mongoConfig.dbName);
  const products = db.collection("products");

  const rows = await products
    .find(
      { isDeleted: { $ne: true } },
      {
        projection: {
          title: 1,
          slug: 1,
          source: 1,
          brand: 1,
          attributes: 1,
          productAttributes: 1,
          specificationAttributes: 1,
          variantAttributes: 1,
          shortDescription: 1,
          description: 1,
          usp: 1,
          otherProductLink: 1,
          aboutProduct: 1,
          productHighlights: 1,
          detailedDescription: 1,
        },
      },
    )
    .toArray();

  let scanned = 0;
  let changed = 0;
  let wpUsed = 0;
  let generatedUsed = 0;

  const sampleChanges = [];

  for (const row of rows) {
    scanned += 1;
    const wpId = Number(row?.source?.wpProductId || 0);
    const wpContent = wpId ? wpContentById.get(wpId) : null;
    const patch = buildUpdatedContent(row, wpContent || {});

    if (!patch.changed) {
      continue;
    }

    if (isMeaningful(wpContent?.excerpt) || isMeaningful(wpContent?.content)) {
      wpUsed += 1;
    } else {
      generatedUsed += 1;
    }

    changed += 1;
    if (sampleChanges.length < 20) {
      sampleChanges.push({
        title: row.title,
        slug: row.slug,
        wpId: wpId || null,
      });
    }

    if (!dryRun) {
      await products.updateOne(
        { _id: row._id },
        {
          $set: {
            shortDescription: patch.next.shortDescription,
            usp: patch.next.usp,
            otherProductLink: patch.next.otherProductLink,
            aboutProduct: patch.next.aboutProduct,
            productHighlights: patch.next.productHighlights,
            detailedDescription: patch.next.detailedDescription,
            updatedAt: new Date(),
          },
        },
      );
    }
  }

  await client.close();

  console.log(
    JSON.stringify(
      {
        dryRun,
        scanned,
        changed,
        wpUsed,
        generatedUsed,
        wpSource,
        wpContentRows: wpContentById.size,
        note: "description field was NOT updated",
        sampleChanges,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("sync-product-content-from-wp failed:", error.message);
  process.exit(1);
});
