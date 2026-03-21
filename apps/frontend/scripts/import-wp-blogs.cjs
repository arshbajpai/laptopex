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

function parseDate(value) {
  if (!value) {
    return new Date();
  }

  const normalized = String(value).trim().replace(" ", "T");
  if (!normalized || normalized.startsWith("0000-00-00")) {
    return new Date();
  }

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
  return !raw.includes("noindex");
}

function normalizeSiteUrl(siteUrl) {
  return (siteUrl || "").replace(/\/+$/, "");
}

const LOCALHOST_URL_PATTERN =
  /https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(?:\/laptopex)?(?:\/[^\s"'<>)]*)?(?:\?[^\s"'<>)]*)?(?:#[^\s"'<>)]*)?/gi;

function normalizeLocalhostPath(pathname = "/") {
  const raw = String(pathname || "").trim().replace(/\\/g, "/");
  const lowered = raw.toLowerCase();

  if (!raw || raw === "/") {
    return "/";
  }

  if (lowered === "/laptopex") {
    return "/";
  }

  if (lowered.startsWith("/laptopex/")) {
    const stripped = raw.slice("/laptopex".length);
    return stripped.startsWith("/") ? stripped : `/${stripped}`;
  }

  return raw.startsWith("/") ? raw : `/${raw}`;
}

function replaceLocalhostUrls(input, siteUrl) {
  if (!input || typeof input !== "string") {
    return input || "";
  }

  const baseUrl = normalizeSiteUrl(siteUrl);
  if (!baseUrl) {
    return input;
  }

  return input.replace(LOCALHOST_URL_PATTERN, (match) => {
    try {
      const parsed = new URL(match);
      const normalizedPath = normalizeLocalhostPath(parsed.pathname || "/");
      const trimmedPath = normalizedPath === "/" ? "" : normalizedPath.replace(/\/+$/, "");
      return `${baseUrl}${trimmedPath}${parsed.search || ""}${parsed.hash || ""}`;
    } catch {
      return match;
    }
  });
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

function stripHtml(value = "") {
  return value
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildExcerpt(excerpt, content) {
  const explicit = String(excerpt || "").trim();
  if (explicit) {
    return explicit;
  }

  const plain = stripHtml(String(content || ""));
  if (!plain) {
    return "";
  }

  return plain.length > 260 ? `${plain.slice(0, 257)}...` : plain;
}

function createUniqueSlug(desiredSlug, owner, slugOwners) {
  const base = slugify(desiredSlug) || "blog";
  let candidate = base;
  let counter = 1;

  while (slugOwners.has(candidate) && slugOwners.get(candidate) !== owner) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }

  return candidate;
}

function pickPrimaryCategory(categories) {
  if (!Array.isArray(categories) || categories.length === 0) {
    return null;
  }

  const nonUncategorized = categories.find((item) => slugify(item.slug || item.name) !== "uncategorized");
  return nonUncategorized || categories[0];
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

  console.log("Checking Blog model fields...");
  const blogModelPath = path.join(projectRoot, "models", "Blog.js");
  const blogModelText = fs.readFileSync(blogModelPath, "utf8");
  const requiredFields = [
    "title",
    "slug",
    "excerpt",
    "content",
    "featuredImage",
    "author",
    "category",
    "categorySlug",
    "tags",
    "isActive",
    "isDeleted",
    "source",
    "wpPostId",
    "seo",
    "publishedAt",
    "timestamps",
  ];
  const missingFields = requiredFields.filter((field) => !blogModelText.includes(field));
  if (missingFields.length > 0) {
    throw new Error(`Blog model missing fields: ${missingFields.join(", ")}`);
  }
  console.log("Blog model fields verified.");

  const prefix = mysqlConfig.tablePrefix;
  const siteRows = queryTabRows(
    mysqlConfig,
    `SELECT HEX(option_value) FROM \`${prefix}options\` WHERE option_name='siteurl' LIMIT 1;`,
  );
  const siteUrl = normalizeSiteUrl(decodeHexValue(siteRows[0]?.[0]) || fallbackSiteUrl);

  const categoryRowsRaw = queryTabRows(
    mysqlConfig,
    `
SELECT
  t.term_id,
  HEX(t.name),
  HEX(t.slug),
  HEX(tt.description),
  tt.count
FROM \`${prefix}terms\` t
JOIN \`${prefix}term_taxonomy\` tt ON tt.term_id = t.term_id
WHERE tt.taxonomy='category'
ORDER BY t.name;
`,
  );

  const wpCategories = categoryRowsRaw
    .map((row) => ({
      termId: Number(row[0] || 0),
      name: decodeHexValue(row[1]),
      slug: decodeHexValue(row[2]),
      description: decodeHexValue(row[3]),
      count: Number(row[4] || 0),
    }))
    .filter((category) => category.termId > 0 && (category.name || category.slug));

  const postRowsRaw = queryTabRows(
    mysqlConfig,
    `
SELECT
  p.ID,
  HEX(p.post_title),
  HEX(p.post_name),
  HEX(p.post_excerpt),
  HEX(p.post_content),
  p.post_status,
  p.post_date_gmt,
  p.post_modified_gmt,
  p.post_author,
  HEX(MAX(CASE WHEN pm.meta_key='rank_math_title' THEN pm.meta_value END)),
  HEX(MAX(CASE WHEN pm.meta_key='rank_math_description' THEN pm.meta_value END)),
  HEX(MAX(CASE WHEN pm.meta_key='rank_math_canonical_url' THEN pm.meta_value END)),
  HEX(MAX(CASE WHEN pm.meta_key='rank_math_robots' THEN pm.meta_value END)),
  HEX(MAX(CASE WHEN pm.meta_key='_thumbnail_id' THEN pm.meta_value END))
FROM \`${prefix}posts\` p
LEFT JOIN \`${prefix}postmeta\` pm ON pm.post_id = p.ID
WHERE p.post_type='post'
  AND p.post_status NOT IN ('trash', 'auto-draft', 'inherit')
GROUP BY p.ID, p.post_title, p.post_name, p.post_excerpt, p.post_content, p.post_status, p.post_date_gmt, p.post_modified_gmt, p.post_author
ORDER BY p.ID;
`,
  );

  if (postRowsRaw.length === 0) {
    console.log("No WordPress blog posts found.");
    return;
  }

  const posts = postRowsRaw.map((row) => ({
    id: Number(row[0] || 0),
    title: decodeHexValue(row[1]),
    postName: decodeHexValue(row[2]),
    excerpt: decodeHexValue(row[3]),
    content: decodeHexValue(row[4]),
    status: String(row[5] || ""),
    publishedAt: parseDate(row[6]),
    updatedAt: parseDate(row[7]),
    authorId: Number(row[8] || 0),
    seoTitle: decodeHexValue(row[9]),
    seoDescription: decodeHexValue(row[10]),
    seoCanonical: decodeHexValue(row[11]),
    seoRobots: decodeHexValue(row[12]),
    thumbnailId: decodeHexValue(row[13]),
  }));

  const postIds = posts.map((post) => post.id);
  const authorIds = [...new Set(posts.map((post) => post.authorId).filter((id) => id > 0))];
  const thumbnailIds = [
    ...new Set(
      posts
        .map((post) => Number(post.thumbnailId || 0))
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  ];

  const termRowsRaw = queryTabRows(
    mysqlConfig,
    `
SELECT
  tr.object_id,
  HEX(tt.taxonomy),
  HEX(t.name),
  HEX(t.slug)
FROM \`${prefix}term_relationships\` tr
JOIN \`${prefix}term_taxonomy\` tt ON tt.term_taxonomy_id = tr.term_taxonomy_id
JOIN \`${prefix}terms\` t ON t.term_id = tt.term_id
WHERE tr.object_id IN (${postIds.join(",")})
  AND (tt.taxonomy='category' OR tt.taxonomy='post_tag')
ORDER BY tr.object_id;
`,
  );

  const termsByPostId = new Map();
  for (const row of termRowsRaw) {
    const postId = Number(row[0] || 0);
    if (!postId) {
      continue;
    }

    const taxonomy = decodeHexValue(row[1]);
    const name = decodeHexValue(row[2]);
    const slug = decodeHexValue(row[3]);

    const current = termsByPostId.get(postId) || [];
    current.push({
      taxonomy,
      name: name || "",
      slug: slug || "",
    });
    termsByPostId.set(postId, current);
  }

  const authorById = new Map();
  if (authorIds.length > 0) {
    const authorRowsRaw = queryTabRows(
      mysqlConfig,
      `
SELECT
  ID,
  HEX(display_name)
FROM \`${prefix}users\`
WHERE ID IN (${authorIds.join(",")});
`,
    );

    for (const row of authorRowsRaw) {
      const id = Number(row[0] || 0);
      if (!id) {
        continue;
      }
      authorById.set(id, decodeHexValue(row[1]));
    }
  }

  const imageByAttachmentId = new Map();
  if (thumbnailIds.length > 0) {
    const imageRowsRaw = queryTabRows(
      mysqlConfig,
      `
SELECT
  post_id,
  HEX(meta_value)
FROM \`${prefix}postmeta\`
WHERE meta_key='_wp_attached_file'
  AND post_id IN (${thumbnailIds.join(",")});
`,
    );

    for (const row of imageRowsRaw) {
      const id = Number(row[0] || 0);
      if (!id) {
        continue;
      }
      imageByAttachmentId.set(id, decodeHexValue(row[1]));
    }
  }

  const client = new MongoClient(mongoConfig.uri, {
    serverSelectionTimeoutMS: 30000,
  });
  await client.connect();

  const db = client.db(mongoConfig.dbName);
  const blogsCollection = db.collection("blogs");
  const blogCategoriesCollection = db.collection("blogcategories");
  const redirectsCollection = db.collection("redirects");
  const existingBlogs = await blogsCollection
    .find({}, { projection: { _id: 1, slug: 1, source: 1 } })
    .toArray();

  let importedCategoriesCreated = 0;
  let importedCategoriesUpdated = 0;

  for (const category of wpCategories) {
    const slug = slugify(category.slug || category.name);
    if (!slug) {
      continue;
    }

    const payload = {
      name: category.name || category.slug || slug,
      slug,
      description: category.description || "",
      isActive: true,
      isDeleted: false,
      source: {
        platform: "wordpress",
        wpTermId: category.termId,
      },
      updatedAt: new Date(),
    };

    const result = await blogCategoriesCollection.updateOne(
      {
        $or: [{ "source.wpTermId": category.termId }, { slug }],
      },
      {
        $set: payload,
        $setOnInsert: { createdAt: new Date() },
      },
      { upsert: true },
    );

    if (result.upsertedCount > 0) {
      importedCategoriesCreated += 1;
    } else if (result.matchedCount > 0) {
      importedCategoriesUpdated += 1;
    }
  }

  const slugOwners = new Map();
  const ownerCurrentSlug = new Map();
  for (const existingBlog of existingBlogs) {
    const owner = existingBlog?.source?.wpPostId
      ? `wp:${existingBlog.source.wpPostId}`
      : `doc:${existingBlog._id}`;

    if (existingBlog.slug) {
      slugOwners.set(existingBlog.slug, owner);
      ownerCurrentSlug.set(owner, existingBlog.slug);
    }
  }

  let created = 0;
  let updated = 0;
  let redirectsCreated = 0;

  async function ensureRedirect(oldUrl, newUrl) {
    if (!oldUrl || !newUrl || oldUrl === newUrl) {
      return;
    }

    const normalizedOld = oldUrl.startsWith("/") ? oldUrl : `/${oldUrl}`;
    const normalizedNew = newUrl.startsWith("/") ? newUrl : `/${newUrl}`;

    const result = await redirectsCollection.updateOne(
      { oldUrl: normalizedOld },
      {
        $setOnInsert: {
          oldUrl: normalizedOld,
          newUrl: normalizedNew,
          redirectType: 301,
          status: "active",
          hitsCount: 0,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      },
      { upsert: true },
    );

    if (result.upsertedCount > 0) {
      redirectsCreated += 1;
    }
  }

  for (const post of posts) {
    const owner = `wp:${post.id}`;
    const terms = termsByPostId.get(post.id) || [];

    const postCategories = terms.filter((term) => term.taxonomy === "category");
    const categoryPairs = [];
    const categorySlugSet = new Set();
    postCategories.forEach((term) => {
      const name = String(term.name || "").trim();
      const decodedSlug = decodeWpSlug(term.slug || "");
      const slug = slugify(decodedSlug || name);
      if (!name || !slug || categorySlugSet.has(slug)) {
        return;
      }
      categorySlugSet.add(slug);
      categoryPairs.push({ name, slug });
    });
    const categoryNames = categoryPairs.map((item) => item.name);
    const categorySlugs = categoryPairs.map((item) => item.slug);
    const primaryCategory = pickPrimaryCategory(postCategories) || categoryPairs[0];
    const categoryName = primaryCategory?.name || "";
    const primarySlugRaw = decodeWpSlug(primaryCategory?.slug || "");
    const categorySlug = slugify(primarySlugRaw || categoryName);

    const tagPairs = [];
    const tagSlugSet = new Set();
    terms
      .filter((term) => term.taxonomy === "post_tag")
      .forEach((term) => {
        const name = String(term.name || "").trim();
        const decodedSlug = decodeWpSlug(term.slug || "");
        const slug = slugify(decodedSlug || name);
        if (!name || !slug || tagSlugSet.has(slug)) {
          return;
        }
        tagSlugSet.add(slug);
        tagPairs.push({ name, slug });
      });
    const tags = tagPairs.map((item) => item.name);
    const tagSlugs = tagPairs.map((item) => item.slug);

    const thumbnailId = Number(post.thumbnailId || 0);
    const featuredImage = buildImageUrl(siteUrl, imageByAttachmentId.get(thumbnailId));

    const decodedPostName = decodeWpSlug(post.postName || "");
    const slugSeed = slugify(decodedPostName || post.postName || post.title) || `blog-${post.id}`;
    const nextSlug = createUniqueSlug(slugSeed, owner, slugOwners);
    const oldSlug = ownerCurrentSlug.get(owner);
    if (oldSlug && oldSlug !== nextSlug && slugOwners.get(oldSlug) === owner) {
      slugOwners.delete(oldSlug);
    }
    slugOwners.set(nextSlug, owner);
    ownerCurrentSlug.set(owner, nextSlug);

    const payload = {
      title: post.title || `Blog ${post.id}`,
      slug: nextSlug,
      excerpt: replaceLocalhostUrls(buildExcerpt(post.excerpt, post.content), siteUrl),
      content: replaceLocalhostUrls(post.content || "", siteUrl),
      featuredImage,
      author: authorById.get(post.authorId) || "",
      category: categoryName,
      categorySlug,
      categories: categoryNames,
      categorySlugs,
      tags,
      tagSlugs,
      isActive: post.status === "publish",
      isDeleted: false,
      source: {
        platform: "wordpress",
        wpPostId: post.id,
      },
      seo: {
        metaTitle: post.seoTitle || "",
        metaDescription: post.seoDescription || "",
        canonical: replaceLocalhostUrls(post.seoCanonical || "", siteUrl),
        index: parseSeoIndex(post.seoRobots),
      },
      publishedAt: post.publishedAt,
      updatedAt: post.updatedAt,
    };

    const result = await blogsCollection.updateOne(
      { "source.wpPostId": post.id },
      {
        $set: payload,
        $setOnInsert: { createdAt: post.publishedAt || new Date() },
      },
      { upsert: true },
    );

    if (oldSlug && oldSlug !== nextSlug) {
      await ensureRedirect(`/${oldSlug}`, `/${nextSlug}`);
    }

    if (decodedPostName) {
      const decodedPath = `/${decodedPostName}`;
      if (decodedPath !== `/${nextSlug}`) {
        await ensureRedirect(decodedPath, `/${nextSlug}`);
      }
    }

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
        importedBlogCategoriesFromWordpress: wpCategories.length,
        importedCategoriesCreated,
        importedCategoriesUpdated,
        importedBlogsFromWordpress: posts.length,
        created,
        updated,
        redirectsCreated,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("Blog import failed:", error.message);
  process.exit(1);
});
