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
  return value
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function parseNumber(value, fallback = 0) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return parsed;
}

function parsePositiveInt(value, fallback = 0) {
  const parsed = Number.parseInt(value, 10);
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

function pickPrimaryCategory(categoryDocs) {
  if (!Array.isArray(categoryDocs) || categoryDocs.length === 0) {
    return null;
  }

  const withParent = categoryDocs.find((category) => category.parentId);
  return withParent || categoryDocs[0];
}

function normalizeStockStatus(rawStatus, stockValue) {
  const normalized = String(rawStatus || "").toLowerCase();
  if (normalized === "instock") {
    return "in_stock";
  }
  if (normalized === "outofstock") {
    return "out_of_stock";
  }

  return stockValue > 0 ? "in_stock" : "out_of_stock";
}

function createUniqueSlug(desiredSlug, owner, slugOwners) {
  const base = slugify(desiredSlug) || "product";
  let candidate = base;
  let counter = 1;

  while (slugOwners.has(candidate) && slugOwners.get(candidate) !== owner) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }

  return candidate;
}

function ensureArrayMapValue(map, key) {
  const current = map.get(key) || [];
  map.set(key, current);
  return current;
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

  console.log("Checking Product model fields...");
  const productModelPath = path.join(projectRoot, "models", "Product.js");
  const modelText = fs.readFileSync(productModelPath, "utf8");
  const requiredFields = [
    "title",
    "slug",
    "categoryId",
    "productType",
    "sku",
    "basePrice",
    "comparePrice",
    "stock",
    "stockStatus",
    "images",
    "isActive",
    "isDeleted",
    "source",
    "wpProductId",
    "seo",
    "timestamps",
  ];
  const missing = requiredFields.filter((field) => !modelText.includes(field));
  if (missing.length > 0) {
    throw new Error(`Product model missing fields: ${missing.join(", ")}`);
  }
  console.log("Product model fields verified.");

  const prefix = mysqlConfig.tablePrefix;
  const siteRows = queryTabRows(
    mysqlConfig,
    `SELECT HEX(option_value) FROM \`${prefix}options\` WHERE option_name='siteurl' LIMIT 1;`,
  );
  const siteUrl = normalizeSiteUrl(decodeHexValue(siteRows[0]?.[0]) || fallbackSiteUrl);

  const productRowsRaw = queryTabRows(
    mysqlConfig,
    `
SELECT
  ID,
  HEX(post_title),
  HEX(post_name),
  HEX(post_excerpt),
  HEX(post_content),
  post_status,
  post_date_gmt,
  post_modified_gmt
FROM \`${prefix}posts\`
WHERE post_type='product'
  AND post_status NOT IN ('trash', 'auto-draft')
ORDER BY ID;
`,
  );

  if (productRowsRaw.length === 0) {
    console.log("No WooCommerce products found.");
    return;
  }

  const productRows = productRowsRaw.map((row) => ({
    id: Number(row[0] || 0),
    title: decodeHexValue(row[1]),
    postName: decodeHexValue(row[2]),
    excerpt: decodeHexValue(row[3]),
    content: decodeHexValue(row[4]),
    status: String(row[5] || ""),
    createdAt: parseDate(row[6]),
    updatedAt: parseDate(row[7]),
  }));

  const variationRowsRaw = queryTabRows(
    mysqlConfig,
    `
SELECT
  v.ID,
  v.post_parent,
  v.post_status
FROM \`${prefix}posts\` v
JOIN \`${prefix}posts\` p ON p.ID = v.post_parent
WHERE v.post_type='product_variation'
  AND v.post_status NOT IN ('trash', 'auto-draft')
  AND p.post_type='product'
  AND p.post_status NOT IN ('trash', 'auto-draft')
ORDER BY v.ID;
`,
  );

  const variationRows = variationRowsRaw.map((row) => ({
    id: Number(row[0] || 0),
    parentId: Number(row[1] || 0),
    status: String(row[2] || ""),
  }));

  const productIdSet = new Set(productRows.map((product) => product.id));
  const variationsByParent = new Map();
  for (const variation of variationRows) {
    if (!productIdSet.has(variation.parentId)) {
      continue;
    }
    const list = ensureArrayMapValue(variationsByParent, variation.parentId);
    list.push(variation);
  }

  const metaRowsRaw = queryTabRows(
    mysqlConfig,
    `
SELECT
  pm.post_id,
  HEX(pm.meta_key),
  HEX(pm.meta_value)
FROM \`${prefix}postmeta\` pm
JOIN \`${prefix}posts\` p ON p.ID = pm.post_id
WHERE p.post_type IN ('product', 'product_variation')
  AND p.post_status NOT IN ('trash', 'auto-draft')
  AND (
    pm.meta_key IN (
      '_price',
      '_regular_price',
      '_sale_price',
      '_stock',
      '_stock_status',
      '_sku',
      '_thumbnail_id',
      '_product_image_gallery',
      '_manage_stock',
      'total_sales',
      'rank_math_title',
      'rank_math_description',
      'rank_math_canonical_url',
      'rank_math_robots'
    )
    OR pm.meta_key LIKE 'attribute_%'
  );
`,
  );

  const metaByPostId = new Map();
  for (const row of metaRowsRaw) {
    const postId = Number(row[0] || 0);
    const key = decodeHexValue(row[1]);
    if (!postId || !key) {
      continue;
    }
    const value = decodeHexValue(row[2]);
    const current = metaByPostId.get(postId) || {};
    current[key] = value;
    metaByPostId.set(postId, current);
  }

  const termRowsRaw = queryTabRows(
    mysqlConfig,
    `
SELECT
  tr.object_id,
  HEX(tt.taxonomy),
  t.term_id,
  HEX(t.slug),
  HEX(t.name)
FROM \`${prefix}term_relationships\` tr
JOIN \`${prefix}term_taxonomy\` tt ON tt.term_taxonomy_id = tr.term_taxonomy_id
JOIN \`${prefix}terms\` t ON t.term_id = tt.term_id
JOIN \`${prefix}posts\` p ON p.ID = tr.object_id
WHERE p.post_type='product'
  AND p.post_status NOT IN ('trash', 'auto-draft')
  AND (
    tt.taxonomy='product_cat'
    OR tt.taxonomy='product_tag'
    OR tt.taxonomy='product_visibility'
    OR tt.taxonomy LIKE 'pa_%'
  )
ORDER BY tr.object_id;
`,
  );

  const termsByProductId = new Map();
  for (const row of termRowsRaw) {
    const productId = Number(row[0] || 0);
    if (!productId) {
      continue;
    }

    const taxonomy = decodeHexValue(row[1]);
    const termId = Number(row[2] || 0);
    const slug = decodeHexValue(row[3]);
    const name = decodeHexValue(row[4]);
    if (!taxonomy || !name) {
      continue;
    }

    const list = ensureArrayMapValue(termsByProductId, productId);
    list.push({
      taxonomy,
      termId,
      slug,
      name,
    });
  }

  const attachmentIds = new Set();
  for (const product of productRows) {
    const meta = metaByPostId.get(product.id) || {};
    const thumbnailId = parsePositiveInt(meta._thumbnail_id || "", 0);
    if (thumbnailId > 0) {
      attachmentIds.add(thumbnailId);
    }

    const galleryIds = String(meta._product_image_gallery || "")
      .split(",")
      .map((value) => parsePositiveInt(value, 0))
      .filter((value) => value > 0);
    for (const id of galleryIds) {
      attachmentIds.add(id);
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
      const id = Number(row[0] || 0);
      if (!id) {
        continue;
      }
      attachmentMap.set(id, decodeHexValue(row[1]));
    }
  }

  const client = new MongoClient(mongoConfig.uri, {
    serverSelectionTimeoutMS: 30000,
  });
  await client.connect();
  const db = client.db(mongoConfig.dbName);

  const categoriesCollection = db.collection("categories");
  const attributesCollection = db.collection("attributes");
  const productsCollection = db.collection("products");

  await productsCollection.updateMany(
    { productType: { $exists: false } },
    { $set: { productType: "simple" } },
  );
  await productsCollection.updateMany({ sku: { $exists: false } }, { $set: { sku: "" } });
  await productsCollection.updateMany(
    { "source.platform": { $exists: false } },
    { $set: { source: { platform: "manual", wpType: "" } } },
  );

  const [categories, attributes, existingProducts] = await Promise.all([
    categoriesCollection
      .find({}, { projection: { _id: 1, slug: 1, parentId: 1 } })
      .toArray(),
    attributesCollection
      .find({ isDeleted: false }, { projection: { productAttributeKey: 1, source: 1, terms: 1 } })
      .toArray(),
    productsCollection
      .find({}, { projection: { _id: 1, slug: 1, source: 1 } })
      .toArray(),
  ]);

  const categoryBySlug = new Map(categories.map((category) => [category.slug, category]));
  const fallbackCategory = categoryBySlug.get("uncategorized") || null;

  const attributeByTaxonomy = new Map();
  for (const attribute of attributes) {
    const taxonomy = attribute?.source?.wpTaxonomy;
    if (!taxonomy) {
      continue;
    }

    const termMap = new Map();
    for (const term of attribute.terms || []) {
      const key = slugify(term.slug || term.name);
      if (!key) {
        continue;
      }
      termMap.set(key, term.name || "");
    }

    attributeByTaxonomy.set(taxonomy, {
      key: attribute.productAttributeKey || "custom",
      termMap,
    });
  }

  const slugOwners = new Map();
  const ownerCurrentSlug = new Map();
  for (const existingProduct of existingProducts) {
    const owner = existingProduct?.source?.wpProductId
      ? `wp:${existingProduct.source.wpProductId}`
      : `doc:${existingProduct._id}`;

    if (existingProduct.slug) {
      slugOwners.set(existingProduct.slug, owner);
      ownerCurrentSlug.set(owner, existingProduct.slug);
    }
  }

  let created = 0;
  let updated = 0;
  let skippedNoCategory = 0;

  for (const product of productRows) {
    const meta = metaByPostId.get(product.id) || {};
    const terms = termsByProductId.get(product.id) || [];
    const owner = `wp:${product.id}`;

    const categoryDocs = terms
      .filter((term) => term.taxonomy === "product_cat")
      .map((term) => categoryBySlug.get(term.slug))
      .filter(Boolean);

    const primaryCategory = pickPrimaryCategory(categoryDocs) || fallbackCategory;
    if (!primaryCategory) {
      skippedNoCategory += 1;
      continue;
    }

    const productTags = Array.from(
      new Set(
        terms
          .filter((term) => term.taxonomy === "product_tag")
          .map((term) => term.name.trim())
          .filter(Boolean),
      ),
    );

    let brand = "";
    const attributesPayload = {};

    for (const term of terms) {
      if (!term.taxonomy.startsWith("pa_")) {
        continue;
      }

      const normalizedTaxonomy = term.taxonomy.toLowerCase();
      const mapped = attributeByTaxonomy.get(normalizedTaxonomy);
      const mappedKey = mapped?.key || "custom";
      const mappedName =
        mapped?.termMap.get(slugify(term.slug || term.name)) || term.name.trim();

      if (!brand && normalizedTaxonomy.includes("brand")) {
        brand = mappedName;
      }

      if (
        ["processor", "ram", "storage", "screenSize", "generation"].includes(mappedKey) &&
        mappedName &&
        !attributesPayload[mappedKey]
      ) {
        attributesPayload[mappedKey] = mappedName;
      }
    }

    const variationRowsForProduct = variationsByParent.get(product.id) || [];
    const variations = [];

    for (const variation of variationRowsForProduct) {
      const variationMeta = metaByPostId.get(variation.id) || {};
      const variationPrice = parseNumber(
        variationMeta._price || variationMeta._sale_price || variationMeta._regular_price,
        NaN,
      );

      if (!Number.isFinite(variationPrice)) {
        continue;
      }

      const variationStock = parsePositiveInt(variationMeta._stock, 0);
      const variationItem = {
        price: variationPrice,
        stock: variationStock,
        sku: String(variationMeta._sku || "").trim(),
      };

      const regularPrice = parseNumber(variationMeta._regular_price, NaN);
      if (Number.isFinite(regularPrice) && regularPrice > variationPrice) {
        variationItem.comparePrice = regularPrice;
      }

      for (const [metaKey, metaValue] of Object.entries(variationMeta)) {
        if (!metaKey.startsWith("attribute_") || !metaValue) {
          continue;
        }

        const taxonomy = metaKey.replace(/^attribute_/, "").toLowerCase();
        const mapped = attributeByTaxonomy.get(taxonomy);
        const mappedKey = mapped?.key;
        if (!mappedKey || !["ram", "storage"].includes(mappedKey)) {
          continue;
        }

        const normalizedValue = String(metaValue).trim();
        const resolved =
          mapped?.termMap.get(slugify(normalizedValue)) || normalizedValue.replace(/-/g, " ");

        if (resolved) {
          variationItem[mappedKey] = resolved;
        }
      }

      variations.push(variationItem);
    }

    const isVariable = variations.length > 0;
    const minVariationPrice = isVariable
      ? Math.min(...variations.map((variation) => variation.price))
      : NaN;
    const basePrice = Number.isFinite(minVariationPrice)
      ? minVariationPrice
      : parseNumber(meta._price || meta._sale_price || meta._regular_price, 0);

    const regularPrice = parseNumber(meta._regular_price, NaN);
    const comparePrice = Number.isFinite(regularPrice) && regularPrice > basePrice ? regularPrice : undefined;

    const stock = isVariable
      ? variations.reduce((sum, variation) => sum + parsePositiveInt(variation.stock, 0), 0)
      : parsePositiveInt(meta._stock, 0);

    const stockStatus = normalizeStockStatus(meta._stock_status, stock);
    const isFeatured = terms.some(
      (term) => term.taxonomy === "product_visibility" && slugify(term.slug) === "featured",
    );
    const totalSales = parsePositiveInt(meta.total_sales, 0);

    const imageIds = [];
    const thumbnailId = parsePositiveInt(meta._thumbnail_id || "", 0);
    if (thumbnailId > 0) {
      imageIds.push(thumbnailId);
    }

    const galleryIds = String(meta._product_image_gallery || "")
      .split(",")
      .map((value) => parsePositiveInt(value, 0))
      .filter((value) => value > 0);
    imageIds.push(...galleryIds);

    const images = Array.from(
      new Set(
        imageIds
          .map((id) => buildImageUrl(siteUrl, attachmentMap.get(id)))
          .filter(Boolean),
      ),
    );

    const slugSeed = slugify(product.postName || product.title) || `product-${product.id}`;
    const nextSlug = createUniqueSlug(slugSeed, owner, slugOwners);
    const oldSlug = ownerCurrentSlug.get(owner);
    if (oldSlug && oldSlug !== nextSlug && slugOwners.get(oldSlug) === owner) {
      slugOwners.delete(oldSlug);
    }
    slugOwners.set(nextSlug, owner);
    ownerCurrentSlug.set(owner, nextSlug);

    const payload = {
      title: product.title || `Product ${product.id}`,
      slug: nextSlug,
      shortDescription: product.excerpt || "",
      description: product.content || "",
      categoryId: primaryCategory._id,
      brand,
      attributes: attributesPayload,
      variations,
      productType: isVariable ? "variable" : "simple",
      sku: String(meta._sku || "").trim(),
      basePrice,
      ...(comparePrice !== undefined ? { comparePrice } : {}),
      stock,
      stockStatus,
      images,
      featured: isFeatured,
      bestSeller: totalSales > 0,
      isActive: product.status === "publish",
      isDeleted: false,
      tags: productTags,
      source: {
        platform: "wordpress",
        wpProductId: product.id,
        wpParentProductId: 0,
        wpType: isVariable ? "variable" : "simple",
      },
      seo: {
        metaTitle: String(meta.rank_math_title || "").trim(),
        metaDescription: String(meta.rank_math_description || "").trim(),
        canonical: String(meta.rank_math_canonical_url || "").trim(),
        index: parseSeoIndex(meta.rank_math_robots),
      },
      updatedAt: product.updatedAt,
    };

    const result = await productsCollection.updateOne(
      { "source.wpProductId": product.id },
      {
        $set: payload,
        $setOnInsert: { createdAt: product.createdAt },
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
        importedProductsFromWordpress: productRows.length,
        created,
        updated,
        skippedNoCategory,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("Product import failed:", error.message);
  process.exit(1);
});
