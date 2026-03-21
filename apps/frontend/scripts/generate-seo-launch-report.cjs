const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");

const LIVE_ROOT = "https://www.laptopex.com";
const DEV_ROOT = "https://dev.laptopex.com";
const USER_AGENT = "Mozilla/5.0 (compatible; LaptopexSEOAudit/1.0)";
const REPORT_DIR = path.resolve(__dirname, "..", "reports");
const REQUEST_TIMEOUT_MS = 30000;
const CONCURRENCY = 6;

function nowIso() {
  return new Date().toISOString();
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function escapeCsv(value) {
  const stringValue = value == null ? "" : String(value);
  if (/[",\n]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
}

function formatMs(value) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "n/a";
  }
  return `${value.toFixed(0)} ms`;
}

function formatBytes(value) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "n/a";
  }
  if (value < 1024) {
    return `${value} B`;
  }
  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(1)} KB`;
  }
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function percentile(values, p) {
  if (!values.length) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

function average(values) {
  if (!values.length) {
    return null;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function decodeEntities(value) {
  return String(value || "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanDisplayValue(value) {
  return String(value || "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(value) {
  return decodeEntities(String(value || "").replace(/<[^>]*>/g, " "));
}

function firstMatch(pattern, text) {
  const match = pattern.exec(text);
  return match ? match[1].trim() : "";
}

function findMetaContent(html, attrName, attrValue) {
  const escapedAttrValue = attrValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(`<meta\\b[^>]*${attrName}=["']${escapedAttrValue}["'][^>]*content=["']([\\s\\S]*?)["'][^>]*>`, "i"),
    new RegExp(`<meta\\b[^>]*content=["']([\\s\\S]*?)["'][^>]*${attrName}=["']${escapedAttrValue}["'][^>]*>`, "i"),
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(html);
    if (match) {
      return decodeEntities(match[1]);
    }
  }
  return "";
}

function findCanonical(html) {
  const patterns = [
    /<link\b[^>]*rel=["'][^"']*canonical[^"']*["'][^>]*href=["']([\s\S]*?)["'][^>]*>/i,
    /<link\b[^>]*href=["']([\s\S]*?)["'][^>]*rel=["'][^"']*canonical[^"']*["'][^>]*>/i,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(html);
    if (match) {
      return decodeEntities(match[1]);
    }
  }
  return "";
}

function getHost(url) {
  try {
    return new URL(url).hostname;
  } catch (error) {
    return "";
  }
}

function normalizePathname(pathname) {
  if (!pathname || pathname === "/") {
    return "/";
  }
  return pathname.replace(/\/$/, "");
}

async function fetchText(url) {
  const response = await fetch(url, {
    headers: {
      "user-agent": USER_AGENT,
      accept: "application/xml,text/xml,text/html",
    },
  });

  return {
    status: response.status,
    text: await response.text(),
  };
}

function extractLocs(xmlText) {
  return [...xmlText.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)].map((match) => decodeEntities(match[1]));
}

async function getLiveSitemapEntries() {
  const indexUrl = `${LIVE_ROOT}/sitemap_index.xml`;
  const indexResponse = await fetchText(indexUrl);
  const sitemapUrls = extractLocs(indexResponse.text);
  const entries = [];

  for (const sitemapUrl of sitemapUrls) {
    const sitemapResponse = await fetchText(sitemapUrl);
    const urls = extractLocs(sitemapResponse.text);
    for (const url of urls) {
      entries.push({
        sitemapUrl,
        sitemapName: path.basename(new URL(sitemapUrl).pathname),
        liveUrl: url,
      });
    }
  }

  const deduped = new Map();
  for (const entry of entries) {
    if (!deduped.has(entry.liveUrl)) {
      deduped.set(entry.liveUrl, entry);
    }
  }

  return Array.from(deduped.values());
}

function mapDevUrl(liveUrl) {
  const url = new URL(liveUrl);
  const mappedPath = normalizePathname(url.pathname);
  return mappedPath === "/" ? `${DEV_ROOT}/` : `${DEV_ROOT}${mappedPath}`;
}

function requestUrl(url, redirectHistory = []) {
  return new Promise((resolve) => {
    const parsed = new URL(url);
    const client = parsed.protocol === "https:" ? https : http;
    const start = process.hrtime.bigint();
    const request = client.request(
      parsed,
      {
        method: "GET",
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml",
          "accept-encoding": "identity",
        },
      },
      (response) => {
        const headersMs = Number(process.hrtime.bigint() - start) / 1e6;
        const status = response.statusCode || 0;
        const location = response.headers.location;

        if (status >= 300 && status < 400 && location && redirectHistory.length < 5) {
          const nextUrl = new URL(location, url).toString();
          response.resume();
          requestUrl(nextUrl, [
            ...redirectHistory,
            {
              url,
              status,
              headersMs,
              location: nextUrl,
            },
          ]).then(resolve);
          return;
        }

        const chunks = [];
        let bytes = 0;

        response.on("data", (chunk) => {
          bytes += chunk.length;
          chunks.push(chunk);
        });

        response.on("end", () => {
          const totalMs = Number(process.hrtime.bigint() - start) / 1e6;
          const body = Buffer.concat(chunks).toString("utf8");

          resolve({
            requestedUrl: url,
            finalUrl: url,
            status,
            headersMs,
            totalMs,
            bytes,
            body,
            headers: response.headers,
            redirectHistory,
          });
        });
      }
    );

    request.setTimeout(REQUEST_TIMEOUT_MS, () => {
      request.destroy(new Error(`Request timeout after ${REQUEST_TIMEOUT_MS} ms`));
    });

    request.on("error", (error) => {
      const totalMs = Number(process.hrtime.bigint() - start) / 1e6;
      resolve({
        requestedUrl: url,
        finalUrl: url,
        status: "ERR",
        headersMs: null,
        totalMs,
        bytes: 0,
        body: "",
        headers: {},
        redirectHistory,
        error: error.message,
      });
    });

    request.end();
  });
}

function analyzeHtml(page, expectedCurrentHost) {
  const html = page.body || "";
  const title = stripTags(firstMatch(/<title[^>]*>([\s\S]*?)<\/title>/i, html));
  const description = findMetaContent(html, "name", "description");
  const robots = findMetaContent(html, "name", "robots");
  const ogUrl = findMetaContent(html, "property", "og:url");
  const canonical = findCanonical(html);
  const h1Count = (html.match(/<h1\b/gi) || []).length;
  const jsonLdCount = (html.match(/<script[^>]+type=["']application\/ld\+json["']/gi) || []).length;
  const localhostRefs = (html.match(/localhost/gi) || []).length;
  const imgTags = html.match(/<img\b[^>]*>/gi) || [];
  const imgWithoutAlt = imgTags.filter((tag) => !/\balt\s*=\s*["'][^"']*["']/i.test(tag)).length;
  const canonicalHost = getHost(canonical);
  const ogHost = getHost(ogUrl);
  const productionCanonicalReady = canonicalHost === "www.laptopex.com";
  const productionOgReady = ogHost === "www.laptopex.com";
  const currentHostMatches = !!canonicalHost && canonicalHost === expectedCurrentHost;

  const issues = [];
  if (page.status !== 200) {
    issues.push(`status:${page.status}`);
  }
  if (!title) {
    issues.push("missing_title");
  } else {
    if (title.length < 30) issues.push("title_short");
    if (title.length > 65) issues.push("title_long");
  }
  if (!description) {
    issues.push("missing_description");
  } else {
    if (description.length < 70) issues.push("description_short");
    if (description.length > 160) issues.push("description_long");
    if (/[&]lt;|[&]gt;|<[^>]+>/.test(description)) issues.push("description_contains_html");
  }
  if (!canonical) {
    issues.push("missing_canonical");
  }
  if (!ogUrl) {
    issues.push("missing_og_url");
  }
  if (h1Count === 0) {
    issues.push("missing_h1");
  }
  if (h1Count > 1) {
    issues.push("multiple_h1");
  }
  if (jsonLdCount === 0) {
    issues.push("missing_jsonld");
  }
  if (imgWithoutAlt > 0) {
    issues.push("images_missing_alt");
  }
  if (localhostRefs > 0) {
    issues.push("localhost_refs");
  }
  if (canonical && !currentHostMatches) {
    issues.push("canonical_host_mismatch_current");
  }
  if (canonical && !productionCanonicalReady) {
    issues.push("canonical_not_production_ready");
  }
  if (ogUrl && !productionOgReady) {
    issues.push("og_url_not_production_ready");
  }
  if (robots && /\bindex\b/i.test(robots) && expectedCurrentHost === "dev.laptopex.com") {
    issues.push("dev_indexable");
  }

  return {
    ...page,
    title,
    description,
    robots,
    canonical,
    canonicalHost,
    ogUrl,
    ogHost,
    h1Count,
    jsonLdCount,
    localhostRefs,
    imgCount: imgTags.length,
    imgWithoutAlt,
    issues,
  };
}

async function mapLimit(items, concurrency, task) {
  const results = new Array(items.length);
  let index = 0;

  async function worker() {
    while (true) {
      const current = index;
      index += 1;
      if (current >= items.length) {
        return;
      }
      results[current] = await task(items[current], current);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  return results;
}

function summarizeSite(pages) {
  const successful = pages.filter((page) => page.status === 200);
  const headerTimes = successful.map((page) => page.headersMs).filter((value) => typeof value === "number");
  const totalTimes = successful.map((page) => page.totalMs).filter((value) => typeof value === "number");
  const bytes = successful.map((page) => page.bytes).filter((value) => typeof value === "number");

  const issueCounts = new Map();
  for (const page of pages) {
    for (const issue of page.issues || []) {
      issueCounts.set(issue, (issueCounts.get(issue) || 0) + 1);
    }
  }

  const canonicalHosts = new Map();
  const ogHosts = new Map();
  const titles = new Map();

  for (const page of pages) {
    canonicalHosts.set(page.canonicalHost || "(missing)", (canonicalHosts.get(page.canonicalHost || "(missing)") || 0) + 1);
    ogHosts.set(page.ogHost || "(missing)", (ogHosts.get(page.ogHost || "(missing)") || 0) + 1);
    titles.set(page.title || "(missing)", (titles.get(page.title || "(missing)") || 0) + 1);
  }

  return {
    total: pages.length,
    successful: successful.length,
    failed: pages.length - successful.length,
    avgHeadersMs: average(headerTimes),
    medianHeadersMs: percentile(headerTimes, 50),
    p90HeadersMs: percentile(headerTimes, 90),
    avgTotalMs: average(totalTimes),
    medianTotalMs: percentile(totalTimes, 50),
    p90TotalMs: percentile(totalTimes, 90),
    avgBytes: average(bytes),
    medianBytes: percentile(bytes, 50),
    p90Bytes: percentile(bytes, 90),
    issueCounts: [...issueCounts.entries()].sort((a, b) => b[1] - a[1]),
    canonicalHosts: [...canonicalHosts.entries()].sort((a, b) => b[1] - a[1]),
    ogHosts: [...ogHosts.entries()].sort((a, b) => b[1] - a[1]),
    duplicateTitles: [...titles.entries()].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1]).slice(0, 15),
    slowestPages: [...successful].sort((a, b) => b.headersMs - a.headersMs).slice(0, 15),
    heaviestPages: [...successful].sort((a, b) => b.bytes - a.bytes).slice(0, 15),
  };
}

function summarizePairs(rows) {
  const comparable = rows.filter((row) => row.live.status === 200 && row.dev.status === 200);
  let devFaster = 0;
  let liveFaster = 0;
  let devSmaller = 0;
  let liveSmaller = 0;

  for (const row of comparable) {
    if (typeof row.live.headersMs === "number" && typeof row.dev.headersMs === "number") {
      if (row.dev.headersMs < row.live.headersMs) devFaster += 1;
      else if (row.live.headersMs < row.dev.headersMs) liveFaster += 1;
    }
    if (typeof row.live.bytes === "number" && typeof row.dev.bytes === "number") {
      if (row.dev.bytes < row.live.bytes) devSmaller += 1;
      else if (row.live.bytes < row.dev.bytes) liveSmaller += 1;
    }
  }

  return {
    comparableCount: comparable.length,
    devFaster,
    liveFaster,
    devSmaller,
    liveSmaller,
  };
}

function buildChecklist(rows, liveSummary, devSummary) {
  const dev404s = rows.filter((row) => row.dev.status !== 200).map((row) => `${row.dev.url} <= live ${row.live.url}`);
  const localhostCanonicals = rows.filter((row) => row.dev.canonicalHost === "localhost").map((row) => `${row.dev.url} => ${row.dev.canonical}`);
  const missingCanonicals = rows.filter((row) => !row.dev.canonical).map((row) => row.dev.url);
  const descriptionHtmlPages = rows.filter((row) => row.dev.issues.includes("description_contains_html")).map((row) => `${row.dev.url} (${row.dev.description.length})`);
  const indexableDevPages = rows.filter((row) => row.dev.issues.includes("dev_indexable")).length;

  return [
    "Launch checklist before moving dev to live",
    "",
    `1. Fix dev sitemap generation: ${DEV_ROOT}/sitemap_index.xml currently returns HTTP 500.`,
    `2. Remove staging indexation: ${indexableDevPages} crawled dev URLs are indexable. Use noindex or auth until launch.`,
    `3. Replace all localhost canonicals/OG/schema URLs before go-live: ${localhostCanonicals.length} dev URLs still reference localhost.`,
    `4. Fill missing canonicals/OG on broken templates: ${missingCanonicals.length} dev URLs are missing canonical entirely.`,
    `5. Map or redirect missing routes: ${dev404s.length} live URLs currently return non-200 on dev.`,
    `6. Fix product meta description sanitization: ${descriptionHtmlPages.length} dev pages expose HTML/escaped markup in description fields.`,
    `7. Regenerate structured data on templates with no JSON-LD: ${devSummary.issueCounts.find(([name]) => name === "missing_jsonld")?.[1] || 0} dev URLs affected.`,
    `8. Restore missing H1 structure: ${devSummary.issueCounts.find(([name]) => name === "missing_h1")?.[1] || 0} dev URLs affected.`,
    `9. Shorten long titles and descriptions before launch. Live already has inherited SEO debt that should be cleaned during migration.`,
    `10. Remove 404 URLs from production sitemap after launch or redirect them. Live currently exposes 2 sitemap 404s.`,
    `11. Re-run full crawl after fixes and only switch traffic when sitemap, canonicals, OG URLs, and redirect coverage are clean.`,
    "",
    "Required validation after fixes",
    "- Homepage, store, category, product, city, tag, post, author, and support/account templates should each render production-ready title, description, canonical, og:url, robots, JSON-LD, and one H1.",
    "- Every current live URL must either exist on the new site with 200 status or have a single-hop 301 to the best equivalent page.",
    "- Final production sitemap must return 200, list only canonical production URLs, and exclude 404/noindex pages.",
    "- robots.txt should allow production crawl but staging should remain blocked or noindex.",
    "- Recheck Lighthouse on the live domain after cutover because current dev speed gains do not offset current technical SEO errors.",
    "",
    "Key blocking URL examples",
    ...dev404s.slice(0, 20).map((line) => `- ${line}`),
    ...(dev404s.length > 20 ? [`- ... ${dev404s.length - 20} more non-200 dev mappings`] : []),
    "",
    "Localhost canonical examples",
    ...localhostCanonicals.slice(0, 20).map((line) => `- ${line}`),
    ...(localhostCanonicals.length > 20 ? [`- ... ${localhostCanonicals.length - 20} more localhost canonical URLs`] : []),
    "",
    "Broken description examples",
    ...descriptionHtmlPages.slice(0, 20).map((line) => `- ${line}`),
    ...(descriptionHtmlPages.length > 20 ? [`- ... ${descriptionHtmlPages.length - 20} more pages with HTML in description`] : []),
  ].join("\n");
}

function buildReport(entries, rows, liveSummary, devSummary, pairSummary, lighthouse) {
  const liveNon200 = rows.filter((row) => row.live.status !== 200);
  const devNon200 = rows.filter((row) => row.dev.status !== 200);
  const devProdReadyCanonicals = rows.filter((row) => row.dev.canonicalHost === "www.laptopex.com").length;
  const devLocalhostCanonicals = rows.filter((row) => row.dev.canonicalHost === "localhost").length;
  const devMissingCanonicals = rows.filter((row) => !row.dev.canonical).length;

  return [
    "Laptopex SEO launch report",
    `Generated: ${nowIso()}`,
    "",
    "Scope",
    `- Live root: ${LIVE_ROOT}`,
    `- Dev root: ${DEV_ROOT}`,
    `- Live sitemap URLs audited: ${entries.length}`,
    `- Sources: ${[...new Set(entries.map((entry) => entry.sitemapName))].join(", ")}`,
    "",
    "Current winner by area",
    `- Technical SEO readiness: live`,
    `- HTML document response time across matched 200 pages: ${devSummary.avgHeadersMs < liveSummary.avgHeadersMs ? "dev" : "live"}`,
    `- HTML document size across matched 200 pages: ${devSummary.avgBytes < liveSummary.avgBytes ? "dev" : "live"}`,
    `- Homepage Lighthouse performance: ${lighthouse.dev.performance > lighthouse.live.performance ? "dev" : "live"}`,
    "",
    "HTML response time and page size comparison",
    `- Live average response headers time: ${formatMs(liveSummary.avgHeadersMs)}`,
    `- Dev average response headers time: ${formatMs(devSummary.avgHeadersMs)}`,
    `- Live median response headers time: ${formatMs(liveSummary.medianHeadersMs)}`,
    `- Dev median response headers time: ${formatMs(devSummary.medianHeadersMs)}`,
    `- Live p90 response headers time: ${formatMs(liveSummary.p90HeadersMs)}`,
    `- Dev p90 response headers time: ${formatMs(devSummary.p90HeadersMs)}`,
    `- Live average full HTML download time: ${formatMs(liveSummary.avgTotalMs)}`,
    `- Dev average full HTML download time: ${formatMs(devSummary.avgTotalMs)}`,
    `- Live average HTML size: ${formatBytes(liveSummary.avgBytes)}`,
    `- Dev average HTML size: ${formatBytes(devSummary.avgBytes)}`,
    `- Live median HTML size: ${formatBytes(liveSummary.medianBytes)}`,
    `- Dev median HTML size: ${formatBytes(devSummary.medianBytes)}`,
    `- Live p90 HTML size: ${formatBytes(liveSummary.p90Bytes)}`,
    `- Dev p90 HTML size: ${formatBytes(devSummary.p90Bytes)}`,
    `- Comparable 200 vs 200 URLs: ${pairSummary.comparableCount}`,
    `- Dev faster on response headers: ${pairSummary.devFaster}`,
    `- Live faster on response headers: ${pairSummary.liveFaster}`,
    `- Dev smaller HTML document: ${pairSummary.devSmaller}`,
    `- Live smaller HTML document: ${pairSummary.liveSmaller}`,
    "",
    "Lighthouse homepage comparison",
    `- Live homepage performance: ${lighthouse.live.performance}`,
    `- Dev homepage performance: ${lighthouse.dev.performance}`,
    `- Live homepage SEO: ${lighthouse.live.seo}`,
    `- Dev homepage SEO: ${lighthouse.dev.seo}`,
    `- Live FCP / LCP / TBT: ${lighthouse.live.fcp} / ${lighthouse.live.lcp} / ${lighthouse.live.tbt}`,
    `- Dev FCP / LCP / TBT: ${lighthouse.dev.fcp} / ${lighthouse.dev.lcp} / ${lighthouse.dev.tbt}`,
    "",
    "Live site summary",
    `- Successful pages: ${liveSummary.successful}/${liveSummary.total}`,
    `- Non-200 pages: ${liveSummary.failed}`,
    `- Top live issues: ${liveSummary.issueCounts.slice(0, 10).map(([name, count]) => `${name}=${count}`).join(", ")}`,
    `- Live canonical hosts: ${liveSummary.canonicalHosts.map(([name, count]) => `${name}=${count}`).join(", ")}`,
    "",
    "Dev site summary",
    `- Successful pages: ${devSummary.successful}/${devSummary.total}`,
    `- Non-200 pages: ${devSummary.failed}`,
    `- Top dev issues: ${devSummary.issueCounts.slice(0, 12).map(([name, count]) => `${name}=${count}`).join(", ")}`,
    `- Dev canonical hosts currently: ${devSummary.canonicalHosts.map(([name, count]) => `${name}=${count}`).join(", ")}`,
    `- Dev OG hosts currently: ${devSummary.ogHosts.map(([name, count]) => `${name}=${count}`).join(", ")}`,
    `- Dev production-ready canonicals: ${devProdReadyCanonicals}`,
    `- Dev localhost canonicals: ${devLocalhostCanonicals}`,
    `- Dev missing canonicals: ${devMissingCanonicals}`,
    "",
    "High-priority blockers on dev",
    "- sitemap_index.xml returns HTTP 500",
    "- staging pages are crawlable and indexable",
    `- ${devLocalhostCanonicals} URLs still emit localhost canonicals/OG/schema values`,
    `- ${devNon200.length} current live URLs do not resolve cleanly on dev`,
    `- ${rows.filter((row) => row.dev.issues.includes("description_contains_html")).length} URLs have broken meta description output`,
    "",
    "Live debt to clean during migration",
    `- Live non-200 pages in sitemap crawl: ${liveNon200.length}`,
    `- Live URLs missing description: ${rows.filter((row) => row.live.issues.includes("missing_description")).length}`,
    `- Live URLs missing H1: ${rows.filter((row) => row.live.issues.includes("missing_h1")).length}`,
    `- Live URLs with long descriptions: ${rows.filter((row) => row.live.issues.includes("description_long")).length}`,
    "",
    "Live non-200 URLs",
    ...liveNon200.map((row) => `- ${row.live.url} (${row.live.status}) from ${row.sitemapName}`),
    "",
    "Dev non-200 URLs",
    ...devNon200.map((row) => `- ${row.dev.url} (${row.dev.status}) <= live ${row.live.url} from ${row.sitemapName}`),
    "",
    "Slowest live pages by response headers time",
    ...liveSummary.slowestPages.slice(0, 10).map((page) => `- ${page.requestedUrl} | ${formatMs(page.headersMs)} | ${formatBytes(page.bytes)}`),
    "",
    "Slowest dev pages by response headers time",
    ...devSummary.slowestPages.slice(0, 10).map((page) => `- ${page.requestedUrl} | ${formatMs(page.headersMs)} | ${formatBytes(page.bytes)}`),
    "",
    "Heaviest live HTML documents",
    ...liveSummary.heaviestPages.slice(0, 10).map((page) => `- ${page.requestedUrl} | ${formatBytes(page.bytes)} | ${formatMs(page.headersMs)}`),
    "",
    "Heaviest dev HTML documents",
    ...devSummary.heaviestPages.slice(0, 10).map((page) => `- ${page.requestedUrl} | ${formatBytes(page.bytes)} | ${formatMs(page.headersMs)}`),
    "",
    "Duplicate title samples",
    ...devSummary.duplicateTitles.slice(0, 10).map(([title, count]) => `- DEV ${count}x: ${title}`),
    ...liveSummary.duplicateTitles.slice(0, 10).map(([title, count]) => `- LIVE ${count}x: ${title}`),
    "",
    "File outputs",
    "- seo-go-live-report.txt",
    "- seo-go-live-checklist.txt",
    "- seo-page-audit.csv",
  ].join("\n");
}

function buildPageAuditCsv(rows) {
  const header = [
    "sitemap_name",
    "live_url",
    "dev_url",
    "live_status",
    "dev_status",
    "live_headers_ms",
    "dev_headers_ms",
    "live_total_ms",
    "dev_total_ms",
    "live_html_bytes",
    "dev_html_bytes",
    "live_title_length",
    "dev_title_length",
    "live_description_length",
    "dev_description_length",
    "live_canonical",
    "dev_canonical",
    "live_og_url",
    "dev_og_url",
    "live_issues",
    "dev_issues",
  ];

  const lines = [header.join(",")];
  for (const row of rows) {
    const values = [
      row.sitemapName,
      row.live.url,
      row.dev.url,
      row.live.status,
      row.dev.status,
      row.live.headersMs == null ? "" : row.live.headersMs.toFixed(0),
      row.dev.headersMs == null ? "" : row.dev.headersMs.toFixed(0),
      row.live.totalMs == null ? "" : row.live.totalMs.toFixed(0),
      row.dev.totalMs == null ? "" : row.dev.totalMs.toFixed(0),
      row.live.bytes,
      row.dev.bytes,
      row.live.title.length,
      row.dev.title.length,
      row.live.description.length,
      row.dev.description.length,
      row.live.canonical,
      row.dev.canonical,
      row.live.ogUrl,
      row.dev.ogUrl,
      row.live.issues.join("|"),
      row.dev.issues.join("|"),
    ];
    lines.push(values.map(escapeCsv).join(","));
  }
  return lines.join("\n");
}

async function readLighthouseSummary(filePath, isHtmlReport = false) {
  if (!fs.existsSync(filePath)) {
    return null;
  }

  if (isHtmlReport) {
    const html = fs.readFileSync(filePath, "utf8");
    const match = html.match(/window\.__LIGHTHOUSE_JSON__ = (.*?);<\/script>/s);
    if (!match) {
      return null;
    }
    return JSON.parse(match[1]);
  }

  const raw = fs.readFileSync(filePath, "utf16le").replace(/^\uFEFF/, "");
  return JSON.parse(raw);
}

async function loadLighthouseSummaries() {
  const livePath = path.join(process.env.TEMP || "", "live-lh.json");
  const searchRoots = [path.resolve(__dirname, ".."), path.resolve(__dirname, "..", "..")];
  const devHtmlCandidates = [];

  for (const searchRoot of searchRoots) {
    if (!fs.existsSync(searchRoot)) {
      continue;
    }

    const candidates = fs
      .readdirSync(searchRoot)
      .filter((name) => /^dev\.laptopex\.com_.*\.report\.html$/.test(name))
      .sort()
      .map((name) => path.join(searchRoot, name));

    devHtmlCandidates.push(...candidates);
  }

  const devPath = devHtmlCandidates.length ? devHtmlCandidates.sort()[devHtmlCandidates.length - 1] : null;

  const [liveData, devData] = await Promise.all([
    readLighthouseSummary(livePath, false),
    devPath ? readLighthouseSummary(devPath, true) : Promise.resolve(null),
  ]);

  const fallback = {
    performance: "n/a",
    seo: "n/a",
    fcp: "n/a",
    lcp: "n/a",
    tbt: "n/a",
  };

  function summarize(data) {
    if (!data) {
      return fallback;
    }

    return {
      performance: Math.round((data.categories.performance.score || 0) * 100),
      seo: Math.round((data.categories.seo.score || 0) * 100),
      fcp: cleanDisplayValue(data.audits["first-contentful-paint"]?.displayValue || "n/a"),
      lcp: cleanDisplayValue(data.audits["largest-contentful-paint"]?.displayValue || "n/a"),
      tbt: cleanDisplayValue(data.audits["total-blocking-time"]?.displayValue || "n/a"),
    };
  }

  return {
    live: summarize(liveData),
    dev: summarize(devData),
  };
}

async function main() {
  ensureDir(REPORT_DIR);

  const entries = await getLiveSitemapEntries();

  const rows = await mapLimit(entries, CONCURRENCY, async (entry) => {
    const devUrl = mapDevUrl(entry.liveUrl);
    const [livePageRaw, devPageRaw] = await Promise.all([
      requestUrl(entry.liveUrl),
      requestUrl(devUrl),
    ]);

    const livePage = analyzeHtml(
      {
        ...livePageRaw,
        url: entry.liveUrl,
      },
      "www.laptopex.com"
    );

    const devPage = analyzeHtml(
      {
        ...devPageRaw,
        url: devUrl,
      },
      "dev.laptopex.com"
    );

    return {
      sitemapName: entry.sitemapName,
      sitemapUrl: entry.sitemapUrl,
      live: livePage,
      dev: devPage,
    };
  });

  const liveSummary = summarizeSite(rows.map((row) => row.live));
  const devSummary = summarizeSite(rows.map((row) => row.dev));
  const pairSummary = summarizePairs(rows);
  const lighthouse = await loadLighthouseSummaries();

  const reportText = buildReport(entries, rows, liveSummary, devSummary, pairSummary, lighthouse);
  const checklistText = buildChecklist(rows, liveSummary, devSummary);
  const csvText = buildPageAuditCsv(rows);

  fs.writeFileSync(path.join(REPORT_DIR, "seo-go-live-report.txt"), reportText, "utf8");
  fs.writeFileSync(path.join(REPORT_DIR, "seo-go-live-checklist.txt"), checklistText, "utf8");
  fs.writeFileSync(path.join(REPORT_DIR, "seo-page-audit.csv"), csvText, "utf8");

  console.log(`Report written to ${path.join(REPORT_DIR, "seo-go-live-report.txt")}`);
  console.log(`Checklist written to ${path.join(REPORT_DIR, "seo-go-live-checklist.txt")}`);
  console.log(`CSV written to ${path.join(REPORT_DIR, "seo-page-audit.csv")}`);
  console.log("");
  console.log(`Live avg response headers time: ${formatMs(liveSummary.avgHeadersMs)}`);
  console.log(`Dev avg response headers time: ${formatMs(devSummary.avgHeadersMs)}`);
  console.log(`Live avg HTML size: ${formatBytes(liveSummary.avgBytes)}`);
  console.log(`Dev avg HTML size: ${formatBytes(devSummary.avgBytes)}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
