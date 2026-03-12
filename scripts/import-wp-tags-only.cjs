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

function loadWordpressSiteUrl(projectRoot) {
  const env = {
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env"))),
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env.local"))),
  };
  return String(env.WORDPRESS_SITE_URL || "https://www.laptopex.com")
    .trim()
    .replace(/\/+$/, "");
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

function normalizeTagArray(values) {
  const rows = Array.isArray(values) ? values : [];
  const seen = new Set();
  const result = [];

  rows.forEach((item) => {
    const name = String(item || "").trim();
    const tagSlug = slugify(name);
    if (!name || !tagSlug || seen.has(tagSlug)) {
      return;
    }
    seen.add(tagSlug);
    result.push(name);
  });

  return result;
}

function buildTagSlugs(tags) {
  return normalizeTagArray(tags).map((item) => slugify(item)).filter(Boolean);
}

function ensureArrayMapValue(map, key) {
  const current = map.get(key) || [];
  map.set(key, current);
  return current;
}

async function fetchWpPaginatedRows(baseUrl, endpoint) {
  const rows = [];
  const perPage = 100;
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const joiner = endpoint.includes("?") ? "&" : "?";
    const url = `${baseUrl}${endpoint}${joiner}per_page=${perPage}&page=${page}`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`WP API failed for ${endpoint} page ${page} (${response.status})`);
    }
    const data = await response.json();
    if (!Array.isArray(data) || data.length === 0) {
      break;
    }
    rows.push(...data);
    const headerPages = Number.parseInt(response.headers.get("x-wp-totalpages") || "", 10);
    totalPages = Number.isFinite(headerPages) && headerPages > 0 ? headerPages : 1;
    page += 1;
  }

  return rows;
}

async function fetchWpTagsByRest(baseUrl) {
  const [blogTagRows, productTagRows, posts, products] = await Promise.all([
    fetchWpPaginatedRows(baseUrl, "/wp-json/wp/v2/tags"),
    fetchWpPaginatedRows(baseUrl, "/wp-json/wp/v2/product_tag"),
    fetchWpPaginatedRows(baseUrl, "/wp-json/wp/v2/posts?_fields=id,tags"),
    fetchWpPaginatedRows(baseUrl, "/wp-json/wp/v2/product?_fields=id,product_tag"),
  ]);

  const blogTagNameById = new Map();
  blogTagRows.forEach((item) => {
    const id = Number.parseInt(String(item?.id || ""), 10);
    const name = String(item?.name || "").trim();
    if (Number.isFinite(id) && name) {
      blogTagNameById.set(id, name);
    }
  });

  const productTagNameById = new Map();
  productTagRows.forEach((item) => {
    const id = Number.parseInt(String(item?.id || ""), 10);
    const name = String(item?.name || "").trim();
    if (Number.isFinite(id) && name) {
      productTagNameById.set(id, name);
    }
  });

  const wpBlogTagsById = new Map();
  posts.forEach((post) => {
    const postId = Number.parseInt(String(post?.id || ""), 10);
    const tagIds = Array.isArray(post?.tags) ? post.tags : [];
    if (!Number.isFinite(postId) || tagIds.length === 0) {
      return;
    }
    const names = tagIds
      .map((id) => blogTagNameById.get(Number.parseInt(String(id || ""), 10)) || "")
      .filter(Boolean);
    if (names.length > 0) {
      wpBlogTagsById.set(postId, names);
    }
  });

  const wpProductTagsById = new Map();
  products.forEach((product) => {
    const productId = Number.parseInt(String(product?.id || ""), 10);
    const tagIds = Array.isArray(product?.product_tag) ? product.product_tag : [];
    if (!Number.isFinite(productId) || tagIds.length === 0) {
      return;
    }
    const names = tagIds
      .map((id) => productTagNameById.get(Number.parseInt(String(id || ""), 10)) || "")
      .filter(Boolean);
    if (names.length > 0) {
      wpProductTagsById.set(productId, names);
    }
  });

  return {
    wpBlogTagsById,
    wpProductTagsById,
    source: "wordpress-rest-api",
    rows: {
      blogTags: blogTagRows.length,
      productTags: productTagRows.length,
      posts: posts.length,
      products: products.length,
    },
  };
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
  const wordpressSiteUrl = loadWordpressSiteUrl(projectRoot);

  if (!mongoConfig.uri) {
    throw new Error("MONGODB_URI not found in .env/.env.local");
  }

  const prefix = mysqlConfig.tablePrefix || "wp_";
  let wpBlogTagsById = new Map();
  let wpProductTagsById = new Map();
  let wpSourceLabel = "wordpress-mysql";
  let sourceRows = {
    blogTags: 0,
    productTags: 0,
    posts: 0,
    products: 0,
  };

  try {
    const blogTagRows = queryTabRows(
      mysqlConfig,
      `
SELECT p.ID, HEX(CAST(t.name AS BINARY))
FROM \`${prefix}posts\` p
JOIN \`${prefix}term_relationships\` tr ON tr.object_id = p.ID
JOIN \`${prefix}term_taxonomy\` tt ON tt.term_taxonomy_id = tr.term_taxonomy_id
JOIN \`${prefix}terms\` t ON t.term_id = tt.term_id
WHERE p.post_type='post'
  AND tt.taxonomy='post_tag';
`,
    );

    const productTagRows = queryTabRows(
      mysqlConfig,
      `
SELECT p.ID, HEX(CAST(t.name AS BINARY))
FROM \`${prefix}posts\` p
JOIN \`${prefix}term_relationships\` tr ON tr.object_id = p.ID
JOIN \`${prefix}term_taxonomy\` tt ON tt.term_taxonomy_id = tr.term_taxonomy_id
JOIN \`${prefix}terms\` t ON t.term_id = tt.term_id
WHERE p.post_type='product'
  AND tt.taxonomy='product_tag';
`,
    );

    blogTagRows.forEach((row) => {
      const id = Number.parseInt(String(row[0] || ""), 10);
      const name = decodeHexValue(row[1]);
      if (!Number.isFinite(id) || !name) {
        return;
      }
      const list = ensureArrayMapValue(wpBlogTagsById, id);
      list.push(name);
    });

    productTagRows.forEach((row) => {
      const id = Number.parseInt(String(row[0] || ""), 10);
      const name = decodeHexValue(row[1]);
      if (!Number.isFinite(id) || !name) {
        return;
      }
      const list = ensureArrayMapValue(wpProductTagsById, id);
      list.push(name);
    });

    sourceRows = {
      blogTags: blogTagRows.length,
      productTags: productTagRows.length,
      posts: wpBlogTagsById.size,
      products: wpProductTagsById.size,
    };
  } catch (error) {
    console.warn(
      `[import:wp:tags] MySQL source unavailable (${error.message}). Falling back to WP REST API...`,
    );
    let restResult = null;
    try {
      restResult = await fetchWpTagsByRest(wordpressSiteUrl);
    } catch (restError) {
      const fallbackUrl = "https://www.laptopex.com";
      if (wordpressSiteUrl !== fallbackUrl) {
        console.warn(
          `[import:wp:tags] WP REST fetch failed for ${wordpressSiteUrl} (${restError.message}). Retrying with ${fallbackUrl}...`,
        );
        restResult = await fetchWpTagsByRest(fallbackUrl);
      } else {
        throw restError;
      }
    }
    wpBlogTagsById = restResult.wpBlogTagsById;
    wpProductTagsById = restResult.wpProductTagsById;
    wpSourceLabel = restResult.source;
    sourceRows = restResult.rows;
  }

  const client = new MongoClient(mongoConfig.uri, {
    serverSelectionTimeoutMS: 30000,
  });
  await client.connect();

  const db = client.db(mongoConfig.dbName);
  const blogsCollection = db.collection("blogs");
  const productsCollection = db.collection("products");

  const [existingBlogs, existingProducts] = await Promise.all([
    blogsCollection
      .find(
        { "source.wpPostId": { $exists: true, $ne: null } },
        { projection: { _id: 1, source: 1, tags: 1, tagSlugs: 1 } },
      )
      .toArray(),
    productsCollection
      .find(
        { "source.wpProductId": { $exists: true, $ne: null } },
        { projection: { _id: 1, source: 1, tags: 1, tagSlugs: 1 } },
      )
      .toArray(),
  ]);

  let blogUpdated = 0;
  let blogUnchanged = 0;
  let productUpdated = 0;
  let productUnchanged = 0;
  let missingWpBlogTagSource = 0;
  let missingWpProductTagSource = 0;

  for (const blog of existingBlogs) {
    const wpId = Number.parseInt(String(blog?.source?.wpPostId || ""), 10);
    if (!Number.isFinite(wpId)) {
      missingWpBlogTagSource += 1;
      continue;
    }

    const nextTags = normalizeTagArray(wpBlogTagsById.get(wpId) || []);
    const nextTagSlugs = buildTagSlugs(nextTags);
    const currentTags = normalizeTagArray(blog?.tags || []);
    const currentTagSlugs = buildTagSlugs(blog?.tagSlugs || currentTags);

    if (
      JSON.stringify(currentTags) === JSON.stringify(nextTags) &&
      JSON.stringify(currentTagSlugs) === JSON.stringify(nextTagSlugs)
    ) {
      blogUnchanged += 1;
      continue;
    }

    await blogsCollection.updateOne(
      { _id: blog._id },
      {
        $set: {
          tags: nextTags,
          tagSlugs: nextTagSlugs,
          updatedAt: new Date(),
        },
      },
    );
    blogUpdated += 1;
  }

  for (const product of existingProducts) {
    const wpId = Number.parseInt(String(product?.source?.wpProductId || ""), 10);
    if (!Number.isFinite(wpId)) {
      missingWpProductTagSource += 1;
      continue;
    }

    const nextTags = normalizeTagArray(wpProductTagsById.get(wpId) || []);
    const nextTagSlugs = buildTagSlugs(nextTags);
    const currentTags = normalizeTagArray(product?.tags || []);
    const currentTagSlugs = buildTagSlugs(product?.tagSlugs || currentTags);

    if (
      JSON.stringify(currentTags) === JSON.stringify(nextTags) &&
      JSON.stringify(currentTagSlugs) === JSON.stringify(nextTagSlugs)
    ) {
      productUnchanged += 1;
      continue;
    }

    await productsCollection.updateOne(
      { _id: product._id },
      {
        $set: {
          tags: nextTags,
          tagSlugs: nextTagSlugs,
          updatedAt: new Date(),
        },
      },
    );
    productUpdated += 1;
  }

  await client.close();

  console.log(
    JSON.stringify(
      {
        wpBlogRows: sourceRows.blogTags,
        wpProductRows: sourceRows.productTags,
        wpSource: wpSourceLabel,
        wpSourceRows: sourceRows,
        blogsFoundInCurrentSystem: existingBlogs.length,
        blogUpdated,
        blogUnchanged,
        missingWpBlogTagSource,
        productsFoundInCurrentSystem: existingProducts.length,
        productUpdated,
        productUnchanged,
        missingWpProductTagSource,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("Tag import failed:", error.message);
  process.exit(1);
});
