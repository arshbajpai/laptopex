const fs = require("fs");
const path = require("path");
const { MongoClient } = require("../../admin/node_modules/mongodb");

const APP_ROOT = path.resolve(__dirname, "..");
const ADMIN_ROOT = path.resolve(__dirname, "../../admin");
const INPUT_FILE = path.join(APP_ROOT, "needs-db-matching-v2.csv");
const OUTPUT_FILE = path.join(APP_ROOT, "matched-redirects.csv");
const REVIEW_FILE = path.join(APP_ROOT, "matched-redirects-review.csv");

const BRAND_CATEGORY = {
  dell: "/dell-second-hand-laptop",
  hp: "/hp-second-hand-laptop",
  lenovo: "/lenovo-second-hand-laptop",
  apple: "/apple-brand",
  macbook: "/apple-brand",
};

const CATEGORY_ALIASES = {
  "product-category/brand/dell": "/dell-second-hand-laptop",
  "product-category/brand/dell-second-hand-laptop": "/dell-second-hand-laptop",
  "product-category/brand/hp": "/hp-second-hand-laptop",
  "product-category/brand/hp-second-hand-laptop": "/hp-second-hand-laptop",
  "product-category/brand/lenovo": "/lenovo-second-hand-laptop",
  "product-category/brand/lenovo-second-hand-laptop": "/lenovo-second-hand-laptop",
  "product-category/processor/i5": "/second-hand-laptop-i5",
  "product-category/processor/second-hand-i5-laptop": "/second-hand-laptop-i5",
  "product-category/processor/i7": "/second-hand-laptop-i7",
  "product-category/processor/i3": "/second-hand-i3-laptop",
  "product-category/price/under-15000": "/laptop-under-15000",
  "product-category/price/laptop-under-15000": "/laptop-under-15000",
  "product-category/price/under-20000": "/laptop-under-20000",
  "product-category/price/laptop-under-20000": "/laptop-under-20000",
  "product-category/price/under-25000": "/laptop-under-25000",
  "product-category/price/laptop-under-25000": "/laptop-under-25000",
  "product-category/price/under-30000": "/laptop-under-30000",
  "product-category/price/laptop-under-30000": "/laptop-under-30000",
  "product-category/price/under-35000": "/laptop-under-35000",
  "product-category/price/laptop-under-35000": "/laptop-under-35000",
  "product-category/generation/2nd": "/2nd-gen-second-hand-laptop",
  "product-category/generation/3rd": "/3rd-gen-second-hand-laptop",
  "product-category/generation/4th": "/4th-gen-second-hand-laptop",
  "product-category/generation/5th": "/5th-gen-second-hand-laptop",
  "product-category/generation/6th": "/6th-gen-second-hand-laptop",
  "product-category/generation/7th": "/7th-gen-second-hand-laptop",
  "product-category/generation/8th": "/8th-gen-second-hand-laptop",
  "product-category/generation/9th": "/9th-generation",
  "product-category/generation/10th": "/10th-gen-refurbished-laptop",
  "product-category/generation/11th": "/11th-gen-laptop",
  "product-category/shop-by-brand": "/store",
  "shop-by-brand/hp-laptops.html": "/hp-second-hand-laptop",
  "shop-by-processor": "/processor",
  "second-hand-i5-laptop": "/second-hand-laptop-i5",
  "second-hand-i7-laptop": "/second-hand-laptop-i7",
  "refurbished-laptop": "/refurbished-laptops",
  "buy-refurbished-laptops": "/refurbished-laptops",
  "refurbished-laptops-gurgaon": "/second-hand-laptop-in-gurgaon",
  "10th-gen-laptop-generation": "/10th-gen-refurbished-laptop",
  "11th": "/11th-gen-laptop",
  "11th-generation": "/11th-gen-laptop",
  "blogs-5": "/blogs",
  "home": "/",
  "checkout-2": "/checkout",
  "store-1": "/store",
  "enquiry": "/contact",
  "product-category/uncategorized": "/store",
  "accessories-and-add-ons": "/store",
  "repair-laptop": "/support",
};

const KNOWN_STATIC_ROUTES = new Set([
  "/",
  "/aboutus",
  "/blogs",
  "/cart",
  "/checkout",
  "/contact",
  "/corporates",
  "/customer-dashboard",
  "/my-account",
  "/my-orders",
  "/reviews",
  "/search",
  "/store",
  "/support",
  "/thank-you",
  "/warranty",
]);

const PRODUCT_STOPWORDS = new Set([
  "product",
  "refurbished",
  "second",
  "hand",
  "2nd",
  "buy",
  "laptop",
  "laptops",
  "core",
  "gen",
  "generation",
  "copy",
  "fhd",
  "hd",
  "gb",
  "ram",
  "ssd",
  "hdd",
  "ddr3",
  "ddr4",
  "dos",
  "windows",
  "black",
  "silver",
  "inch",
  "model",
  "under",
  "price",
  "with",
  "and",
]);

function readEnv(filePath) {
  return fs
    .readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .reduce((env, line) => {
      const match = line.match(/^([^#=]+)=(.*)$/);
      if (match) {
        env[match[1].trim()] = match[2].trim();
      }
      return env;
    }, {});
}

function parseCsv(content) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < content.length; index += 1) {
    const char = content[index];
    const next = content[index + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        index += 1;
        continue;
      }
      inQuotes = !inQuotes;
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(cell);
      cell = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") {
        index += 1;
      }
      row.push(cell);
      if (row.some((value) => String(value || "").trim())) {
        rows.push(row);
      }
      row = [];
      cell = "";
      continue;
    }

    cell += char;
  }

  row.push(cell);
  if (row.some((value) => String(value || "").trim())) {
    rows.push(row);
  }

  return rows;
}

function csvEscape(value) {
  const text = String(value ?? "");
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function writeCsv(filePath, rows) {
  const csv = rows.map((row) => row.map(csvEscape).join(",")).join("\n") + "\n";
  fs.writeFileSync(filePath, csv, "utf8");
}

function safeDecode(value) {
  let current = String(value || "");
  for (let index = 0; index < 2; index += 1) {
    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) {
        break;
      }
      current = decoded;
    } catch {
      break;
    }
  }
  return current;
}

function slugify(value) {
  return safeDecode(value)
    .toLowerCase()
    .replace(/₹/g, "rs")
    .replace(/[“”″]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

function fixKnownTypos(value) {
  return String(value || "")
    .replace(/latitutel|latitutde|latitute|lattitude/gi, "latitude")
    .replace(/elite-book/gi, "elitebook")
    .replace(/pro-book/gi, "probook")
    .replace(/think-pad/gi, "thinkpad");
}

function normalizePath(value, { keepQuery = false } = {}) {
  let input = String(value || "")
    .replace(/\r?\n/g, " ")
    .replace(/\\"/g, '"')
    .replace(/^"+|"+$/g, "")
    .trim();

  if (!input) {
    return "";
  }

  if (/^https?:\/\//i.test(input)) {
    try {
      const parsed = new URL(input);
      input = `${parsed.pathname || "/"}${keepQuery ? parsed.search : ""}`;
    } catch {
      return "";
    }
  }

  input = input.split("#")[0] || "";
  if (!keepQuery) {
    input = input.split("?")[0] || "";
  }
  input = safeDecode(input).replace(/\/{2,}/g, "/").trim();
  if (!input.startsWith("/")) {
    input = `/${input}`;
  }
  if (input.length > 1 && input.endsWith("/")) {
    input = input.slice(0, -1);
  }
  return input;
}

function extractUrlCandidates(raw) {
  const text = String(raw || "")
    .replace(/\r?\n/g, " ")
    .replace(/""/g, '"')
    .replace(/\\"/g, '"')
    .trim();
  const matches = text.match(/https?:\/\/[^"',]+|\/[^"',]+/gi) || [];
  return matches
    .map((candidate) => candidate.replace(/^"+|"+$/g, "").trim())
    .map((candidate) => normalizePath(candidate, { keepQuery: true }))
    .filter(Boolean);
}

function cleanOldUrl(raw, category) {
  const candidates = extractUrlCandidates(raw);
  const normalizedCategory = String(category || "").trim();
  if (candidates.length === 0) {
    return normalizePath(raw, { keepQuery: true }) || String(raw || "").trim();
  }

  if (
    normalizedCategory === "product_page" ||
    normalizedCategory === "product_with_query_params"
  ) {
    const productCandidate = candidates.findLast((item) => item.includes("/product/"));
    if (productCandidate) {
      return productCandidate;
    }
  }

  if (normalizedCategory === "city_page_new_format") {
    const cityCandidate = candidates.findLast((item) =>
      slugify(item).includes("second-hand-laptop-in-"),
    );
    if (cityCandidate) {
      return cityCandidate;
    }
  }

  return candidates[candidates.length - 1];
}

function stripUtilitySegments(pathname) {
  return normalizePath(pathname)
    .replace(/\/(?:feed|embed)$/i, "")
    .replace(/\/page\/\d+$/i, "")
    .replace(/\/-\d+$/i, "");
}

function tokensFor(value) {
  return slugify(fixKnownTypos(value))
    .split("-")
    .flatMap((token) => {
      const compactHpModel = token.match(/^(\d{3,4})(g\d+)$/i);
      if (compactHpModel) {
        return [compactHpModel[1], compactHpModel[2].toLowerCase()];
      }
      return [token];
    })
    .filter(Boolean);
}

function detectBrand(tokens) {
  if (tokens.includes("dell")) return "dell";
  if (tokens.includes("hp") || tokens.includes("hewlett") || tokens.includes("probook") || tokens.includes("elitebook")) return "hp";
  if (tokens.includes("lenovo") || tokens.includes("thinkpad") || tokens.includes("yoga")) return "lenovo";
  if (tokens.includes("apple") || tokens.includes("macbook")) return "apple";
  return "";
}

function detectProcessor(tokens) {
  if (tokens.includes("i3")) return "i3";
  if (tokens.includes("i5")) return "i5";
  if (tokens.includes("i7")) return "i7";
  return "";
}

function productPrefix(tokens) {
  if (tokens.includes("second") || tokens.includes("2nd")) return "second-hand";
  if (tokens.includes("refurbished")) return "refurbished";
  return "";
}

function significantTokens(tokens) {
  return tokens.filter((token) => {
    if (PRODUCT_STOPWORDS.has(token)) return false;
    if (/^\d+$/.test(token) && token.length < 3) return false;
    if (/^\d+(?:gb|tb)$/i.test(token)) return false;
    return true;
  });
}

function productSignature(value) {
  const tokens = tokensFor(value);
  const brand = detectBrand(tokens);
  const processor = detectProcessor(tokens);
  const prefix = productPrefix(tokens);
  const hasLatitude = tokens.includes("latitude");
  const hasElitebook = tokens.includes("elitebook");
  const hasProbook = tokens.includes("probook");
  const hasThinkpad = tokens.includes("thinkpad");
  const hasYoga = tokens.includes("yoga");
  const hasMacbook = tokens.includes("macbook");

  let series = "";
  let model = "";
  let modelCode = "";
  let key = "";

  if (brand === "dell" || hasLatitude) {
    series = "latitude";
    const modelToken = tokens.find((token) => /^e?\d{4}[a-z]?$/.test(token));
    if (modelToken) {
      model = modelToken.startsWith("e") ? modelToken : modelToken;
      modelCode = model.replace(/^e/i, "");
      key = `latitude-${modelCode}`;
    }
  } else if (brand === "hp" || hasElitebook || hasProbook) {
    series = hasProbook ? "probook" : "elitebook";
    const number = tokens.find((token) => /^\d{3,4}$/.test(token));
    const generation = tokens.find((token) => /^g\d+$/i.test(token));
    if (number && generation) {
      model = `${number}-${generation.toLowerCase()}`;
      modelCode = model;
      key = `${series}-${model}`;
    } else if (number) {
      model = number;
      modelCode = model;
      key = `${series}-${model}`;
    }
  } else if (brand === "lenovo" || hasThinkpad || hasYoga) {
    series = hasYoga ? "yoga" : "thinkpad";
    if (tokens.includes("x1") && tokens.includes("carbon")) {
      model = "x1-carbon";
    } else {
      model =
        tokens.find((token) => /^(?:t|x|l)\d{2,3}[a-z]?$/.test(token)) ||
        (tokens.includes("13") ? "13" : "");
    }
    if (model) {
      modelCode = model;
      key = `${series}-${model}`;
    }
  } else if (brand === "apple" || hasMacbook) {
    series = "macbook";
    model = tokens.find((token) => /^a\d{4}$/.test(token)) || "";
    if (model) {
      modelCode = model;
      key = `${series}-${model}`;
    }
  }

  return {
    brand,
    processor,
    prefix,
    series,
    model,
    modelCode,
    key,
    tokens,
    significant: significantTokens(tokens),
    slug: slugify(value),
  };
}

function levenshtein(a, b) {
  const left = String(a || "");
  const right = String(b || "");
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let current = i;
    for (let j = 1; j <= right.length; j += 1) {
      const insert = current + 1;
      const remove = previous[j] + 1;
      const replace = previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1);
      previous[j - 1] = current;
      current = Math.min(insert, remove, replace);
    }
    previous[right.length] = current;
  }
  return previous[right.length];
}

function similarity(a, b) {
  const maxLength = Math.max(String(a || "").length, String(b || "").length);
  if (maxLength === 0) return 1;
  return 1 - levenshtein(a, b) / maxLength;
}

function productScore(input, product) {
  let score = 0;
  const reasons = [];

  if (input.slug && input.slug === product.signature.slug) {
    score += 130;
    reasons.push("exact_slug");
  }

  if (input.key && input.key === product.signature.key) {
    score += input.brand && input.brand === product.signature.brand ? 95 : 78;
    reasons.push("signature");
  }

  if (input.brand && input.brand === product.signature.brand) {
    score += 12;
    reasons.push("brand");
  }

  if (input.series && input.series === product.signature.series) {
    score += 8;
    reasons.push("series");
  }

  if (input.model && input.model === product.signature.model) {
    score += 24;
    reasons.push("model");
  }

  if (
    input.modelCode &&
    input.modelCode === product.signature.modelCode &&
    input.brand &&
    input.brand === product.signature.brand
  ) {
    score += input.series && input.series === product.signature.series ? 16 : 64;
    reasons.push("model_code");
  }

  const inputSet = new Set(input.significant);
  const productSet = new Set(product.signature.significant);
  const overlap = [...inputSet].filter((token) => productSet.has(token));
  score += overlap.length * 5;

  const slugSimilarity = similarity(input.slug, product.signature.slug);
  if (slugSimilarity > 0.82) {
    score += Math.round(slugSimilarity * 18);
    reasons.push("slug_similarity");
  }

  if (input.processor && input.processor === product.signature.processor) {
    score += 4;
  }
  if (input.prefix && input.prefix === product.signature.prefix) {
    score += 4;
  }
  if (product.stockStatus === "in_stock") {
    score += 3;
  }

  return { score, reasons };
}

function chooseProduct(inputPath, products) {
  const normalizedPath = stripUtilitySegments(inputPath);
  const slugSource = normalizedPath.replace(/^\/product\//i, "").replace(/^\//, "");
  const signature = productSignature(slugSource);
  const scored = products
    .map((product) => ({ product, ...productScore(signature, product) }))
    .sort((a, b) => b.score - a.score);
  const best = scored[0];

  if (!best || best.score < 60) {
    return null;
  }

  const seriesMismatch =
    signature.series &&
    best.product.signature.series &&
    signature.series !== best.product.signature.series;

  return {
    url: `/product/${best.product.slug}`,
    confidence: best.score >= 95 && !seriesMismatch ? "high" : "medium",
    score: best.score,
    reason: best.reasons.join("|"),
    product: best.product,
    inputSignature: signature,
  };
}

function normalizeAliasKey(pathname) {
  return slugify(stripUtilitySegments(pathname)).replace(/-/g, "/");
}

function closestBySimilarity(pathSlug, rows, fields) {
  let best = null;
  for (const row of rows) {
    const candidateText = fields.map((field) => row[field] || "").join(" ");
    const candidateSlug = slugify(candidateText);
    const score = Math.max(similarity(pathSlug, slugify(row.slug)), similarity(pathSlug, candidateSlug));
    if (!best || score > best.score) {
      best = { row, score };
    }
  }
  return best;
}

function validExistingPage(basePath, lookups) {
  const normalized = stripUtilitySegments(basePath);
  const slug = normalized.replace(/^\//, "");

  if (!slug) {
    return { url: "/", confidence: "high", reason: "home" };
  }
  if (KNOWN_STATIC_ROUTES.has(normalized)) {
    return { url: normalized, confidence: "high", reason: "static_route" };
  }
  if (lookups.productBySlug.has(slug)) {
    return { url: `/product/${slug}`, confidence: "high", reason: "product_slug" };
  }
  if (lookups.categoryBySlug.has(slug)) {
    return { url: `/${slug}`, confidence: "high", reason: "category_slug" };
  }
  if (lookups.cityBySlug.has(slug)) {
    return { url: `/${slug}`, confidence: "high", reason: "city_slug" };
  }
  if (lookups.pageBySlug.has(slug)) {
    return { url: slug === "home" ? "/" : `/${slug}`, confidence: "high", reason: "cms_page" };
  }
  if (lookups.blogBySlug.has(slug)) {
    return { url: `/${slug}`, confidence: "high", reason: "blog_slug" };
  }

  const blogMatch = normalized.match(/^\/blogs\/([^/?#]+)/);
  if (blogMatch && lookups.blogBySlug.has(blogMatch[1])) {
    return { url: `/${blogMatch[1]}`, confidence: "high", reason: "blog_slug_legacy" };
  }

  const categoryMatch = normalized.match(/^\/product-category\/(.+)$/);
  if (categoryMatch) {
    const aliasUrl = CATEGORY_ALIASES[categoryMatch[0].replace(/^\//, "")];
    if (aliasUrl) {
      return { url: aliasUrl, confidence: "high", reason: "category_alias" };
    }
    const lastSlug = categoryMatch[1].split("/").filter(Boolean).pop();
    const mapped = CATEGORY_ALIASES[`product-category/${lastSlug}`];
    if (mapped) {
      return { url: mapped, confidence: "medium", reason: "category_alias_last" };
    }
  }

  const aliasKey = normalizeAliasKey(normalized);
  const slugWithoutProduct = slug.replace(/^product\//, "");
  const aliasUrl =
    CATEGORY_ALIASES[aliasKey] ||
    CATEGORY_ALIASES[slug] ||
    CATEGORY_ALIASES[slugWithoutProduct];
  if (aliasUrl) {
    return { url: aliasUrl, confidence: aliasUrl === "/store" ? "medium" : "high", reason: "alias" };
  }

  return null;
}

function fallbackByBrand(pathname) {
  const brand = detectBrand(tokensFor(pathname));
  if (brand && BRAND_CATEGORY[brand]) {
    return {
      url: BRAND_CATEGORY[brand],
      confidence: "low",
      reason: "brand_fallback",
    };
  }
  return null;
}

function matchCity(pathname, cityPages) {
  const slug = slugify(pathname);
  const citySlug = slug
    .replace(/^second-hand-laptop-in-/, "")
    .replace(/^.*second-hand-laptop-in-/, "");

  const exact =
    cityPages.find((city) => slugify(city.slug) === slug) ||
    cityPages.find((city) => slugify(city.cityName) === citySlug) ||
    cityPages.find((city) => slugify(city.slug).endsWith(`-${citySlug}`));

  if (exact) {
    return { url: `/${exact.slug}`, confidence: "high", reason: "city_exact" };
  }

  const best = closestBySimilarity(citySlug, cityPages, ["cityName", "slug"]);
  if (best && best.score >= 0.74) {
    return {
      url: `/${best.row.slug}`,
      confidence: best.score >= 0.88 ? "high" : "medium",
      reason: `city_fuzzy_${best.score.toFixed(2)}`,
    };
  }

  return null;
}

function matchOther(pathname, lookups) {
  const basePath = stripUtilitySegments(pathname);
  const existing = validExistingPage(basePath, lookups);
  if (existing) {
    return existing;
  }

  const slug = basePath.replace(/^\//, "").replace(/^blogs\//, "");
  const bestBlog = closestBySimilarity(slugify(slug), [...lookups.blogBySlug.values()], [
    "slug",
    "title",
  ]);
  if (bestBlog && bestBlog.score >= 0.9) {
    return {
      url: `/${bestBlog.row.slug}`,
      confidence: "medium",
      reason: `blog_fuzzy_${bestBlog.score.toFixed(2)}`,
    };
  }

  if (/^\/(?:author|tag|product-tag)\//.test(basePath)) {
    return { url: "/blogs", confidence: "low", reason: "archive_fallback" };
  }

  if (/^\/wp-content\/uploads\/.+\.pdf$/i.test(basePath)) {
    return { url: "MANUAL_REVIEW", confidence: "low", status: "needs_review", reason: "pdf_manual" };
  }

  const categoryFallback = fallbackByBrand(basePath);
  if (categoryFallback) {
    return categoryFallback;
  }

  if (/refurbish|refurbished/.test(slugify(basePath))) {
    return { url: "/refurbished-laptops", confidence: "low", reason: "refurbished_fallback" };
  }

  return null;
}

function statusFor(match) {
  return match?.status || (match?.url === "MANUAL_REVIEW" ? "needs_review" : "active");
}

function result(oldUrl, match, reason) {
  if (!match) {
    return {
      old_url: oldUrl,
      new_url: "MANUAL_REVIEW",
      redirect_type: "301",
      status: "needs_review",
      confidence: "low",
      reason: reason || "no_match",
    };
  }

  return {
    old_url: oldUrl,
    new_url: match.url,
    redirect_type: "301",
    status: statusFor(match),
    confidence: match.confidence || "low",
    reason: match.reason || reason || "",
  };
}

async function main() {
  const env = readEnv(path.join(ADMIN_ROOT, ".env.local"));
  const client = new MongoClient(env.MONGODB_URI);
  await client.connect();
  const db = client.db(env.MONGODB_DB || "laptopex");

  const [productsRaw, categories, pages, cityPages, blogs] = await Promise.all([
    db
      .collection("products")
      .find({ isDeleted: { $ne: true }, isActive: { $ne: false } })
      .project({ title: 1, slug: 1, stockStatus: 1 })
      .toArray(),
    db
      .collection("categories")
      .find({ isDeleted: { $ne: true }, isActive: { $ne: false } })
      .project({ name: 1, slug: 1 })
      .toArray(),
    db.collection("pages").find({ isDeleted: { $ne: true } }).project({ title: 1, slug: 1 }).toArray(),
    db
      .collection("citypages")
      .find({ isDeleted: { $ne: true }, status: "public" })
      .project({ cityName: 1, slug: 1 })
      .toArray(),
    db
      .collection("blogs")
      .find({ isDeleted: { $ne: true }, isActive: { $ne: false } })
      .project({ title: 1, slug: 1 })
      .toArray(),
  ]);

  const products = productsRaw.map((product) => ({
    ...product,
    signature: productSignature(`${product.slug} ${product.title}`),
  }));

  const lookups = {
    productBySlug: new Map(products.map((item) => [item.slug, item])),
    categoryBySlug: new Map(categories.map((item) => [item.slug, item])),
    pageBySlug: new Map(pages.map((item) => [item.slug, item])),
    cityBySlug: new Map(cityPages.map((item) => [item.slug, item])),
    blogBySlug: new Map(blogs.map((item) => [item.slug, item])),
  };

  const parsedRows = parseCsv(fs.readFileSync(INPUT_FILE, "utf8"));
  const [header, ...inputRows] = parsedRows;
  if (!header || slugify(header[0]) !== "old-url") {
    throw new Error("Input CSV header must start with old_url.");
  }

  const outputRows = [["old_url", "new_url", "redirect_type", "status", "confidence"]];
  const reviewRows = [["old_url", "category", "new_url", "confidence", "reason"]];

  for (const row of inputRows) {
    const rawOldUrl = row[0] || "";
    const category = String(row[1] || "").trim();
    const oldUrl = cleanOldUrl(rawOldUrl, category);
    const basePath = stripUtilitySegments(oldUrl);
    let match = null;

    if (category === "city_page_new_format") {
      match = matchCity(basePath, cityPages);
    }

    if (!match) {
      const existing = validExistingPage(basePath, lookups);
      if (existing) {
        match = existing;
      }
    }

    if (
      !match &&
      ["product_page", "static_or_brand_page", "product_with_query_params", "query_param_other"].includes(category)
    ) {
      match = chooseProduct(basePath, products);
    }

    if (!match && category === "query_param_other") {
      match = matchOther(basePath, lookups);
    }

    if (!match && category === "other") {
      match = matchOther(basePath, lookups);
    }

    if (!match) {
      match = fallbackByBrand(basePath);
    }

    const rowResult = result(oldUrl, match);
    outputRows.push([
      rowResult.old_url,
      rowResult.new_url,
      rowResult.redirect_type,
      rowResult.status,
      rowResult.confidence,
    ]);
    reviewRows.push([
      rowResult.old_url,
      category,
      rowResult.new_url,
      rowResult.confidence,
      rowResult.reason,
    ]);
  }

  writeCsv(OUTPUT_FILE, outputRows);
  writeCsv(REVIEW_FILE, reviewRows);

  const counts = outputRows.slice(1).reduce(
    (acc, row) => {
      acc.total += 1;
      acc[row[4]] = (acc[row[4]] || 0) + 1;
      if (row[1] === "MANUAL_REVIEW" || row[3] === "needs_review") {
        acc.manual += 1;
      }
      return acc;
    },
    { total: 0, high: 0, medium: 0, low: 0, manual: 0 },
  );

  console.log(JSON.stringify(counts, null, 2));
  console.log(`Wrote ${OUTPUT_FILE}`);
  console.log(`Wrote ${REVIEW_FILE}`);
  await client.close();
}

main().catch(async (error) => {
  console.error(error);
  process.exit(1);
});
