#!/usr/bin/env node

const fs = require("node:fs");
const path = require("node:path");
const https = require("node:https");
const http = require("node:http");
const { loadEnvConfig } = require("@next/env");

const PROJECT_ROOT = process.cwd();
const OUTPUT_DIR = path.join(PROJECT_ROOT, "reports");
const OUTPUT_FILE = path.join(OUTPUT_DIR, "wp-old-urls-unmapped.txt");
const OLD_SITEMAP_INDEX_URL = process.env.WP_SITEMAP_INDEX_URL || "https://www.laptopex.com/sitemap_index.xml";
const CURRENT_SITEMAP_URL = process.env.CURRENT_SITEMAP_URL || "https://dev.laptopex.com/sitemap_index.xml";
const BASE_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://laptopex.com";

loadEnvConfig(PROJECT_ROOT);

const STATIC_PATHS = [
  "/",
  "/store",
  "/search",
  "/checkout",
  "/thank-you",
  "/contact",
  "/aboutus",
  "/support",
  "/corporates",
  "/privacy-policy",
  "/terms-conditions",
  "/shipping-policy",
  "/returns-exchanges",
];

function fetchText(url) {
  return new Promise((resolve, reject) => {
    const requester = String(url).toLowerCase().startsWith("https://") ? https : http;
    requester
      .get(
        url,
        {
          headers: {
            "user-agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "accept-language": "en-US,en;q=0.9",
          },
        },
        (response) => {
          let data = "";
          response.on("data", (chunk) => {
            data += chunk;
          });
          response.on("end", () => {
            if (response.statusCode < 200 || response.statusCode > 299) {
              reject(new Error(`Request failed for ${url} with status ${response.statusCode}`));
              return;
            }
            resolve(data);
          });
        },
      )
      .on("error", reject);
  });
}

function extractLocUrls(xml) {
  const source = typeof xml === "string" ? xml : "";
  const matches = [...source.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)];
  return matches
    .map((entry) => String(entry?.[1] || "").trim())
    .filter(Boolean);
}

function normalizePathFromUrl(urlLike) {
  const raw = String(urlLike || "").trim();
  if (!raw) {
    return "";
  }

  try {
    const parsed = raw.startsWith("http://") || raw.startsWith("https://")
      ? new URL(raw)
      : new URL(raw, BASE_SITE_URL);
    let pathname = decodeURIComponent(parsed.pathname || "/").replace(/\/{2,}/g, "/");
    if (!pathname.startsWith("/")) {
      pathname = `/${pathname}`;
    }
    if (pathname.length > 1) {
      pathname = pathname.replace(/\/+$/, "");
    }
    return pathname || "/";
  } catch {
    return "";
  }
}

async function loadOldUrlsFromWordPressSitemaps() {
  const sitemapXml = await fetchText(OLD_SITEMAP_INDEX_URL);
  const childSitemaps = extractLocUrls(sitemapXml).filter((url) => /\.xml(\?.*)?$/i.test(url));
  const oldUrlSet = new Set();
  const failedSitemaps = [];

  for (const sitemapUrl of childSitemaps) {
    try {
      const childXml = await fetchText(sitemapUrl);
      extractLocUrls(childXml).forEach((url) => oldUrlSet.add(url));
    } catch (error) {
      failedSitemaps.push({
        sitemapUrl,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return {
    childSitemaps,
    oldUrls: [...oldUrlSet],
    failedSitemaps,
  };
}

async function loadCurrentSitePathsFromCurrentSitemap() {
  const currentXml = await fetchText(CURRENT_SITEMAP_URL);
  const currentUrls = extractLocUrls(currentXml);
  const pathSet = new Set(STATIC_PATHS);
  currentUrls.forEach((url) => {
    const normalized = normalizePathFromUrl(url);
    if (normalized) {
      pathSet.add(normalized);
    }
  });
  return pathSet;
}

function buildOutput({
  oldSitemapIndexUrl,
  totalOldUrls,
  totalCurrentPaths,
  unmappedRows,
  failedSitemaps,
  fetchedChildSitemaps,
}) {
  const lines = [];
  lines.push(`# Generated At: ${new Date().toISOString()}`);
  lines.push(`# Old Sitemap Index: ${oldSitemapIndexUrl}`);
  lines.push(`# Current Sitemap: ${CURRENT_SITEMAP_URL}`);
  lines.push(`# Child Sitemaps Parsed: ${fetchedChildSitemaps}`);
  lines.push(`# Old URLs Found: ${totalOldUrls}`);
  lines.push(`# Current Paths Considered: ${totalCurrentPaths}`);
  lines.push(`# Unmapped Old URLs: ${unmappedRows.length}`);
  lines.push("");

  if (failedSitemaps.length > 0) {
    lines.push("## Failed Child Sitemaps");
    failedSitemaps.forEach((row) => {
      lines.push(`${row.sitemapUrl}  -->  ${row.message}`);
    });
    lines.push("");
  }

  lines.push("## Unmapped URLs (old_url<TAB>normalized_path)");
  unmappedRows.forEach((row) => {
    lines.push(`${row.oldUrl}\t${row.path}`);
  });
  lines.push("");

  return lines.join("\n");
}

async function main() {
  const oldData = await loadOldUrlsFromWordPressSitemaps();
  const currentPathSet = await loadCurrentSitePathsFromCurrentSitemap();

  const uniqueOldRows = oldData.oldUrls
    .map((oldUrl) => ({
      oldUrl,
      path: normalizePathFromUrl(oldUrl),
    }))
    .filter((row) => row.path)
    .filter((row) => row.path !== "/wp-sitemap.xml")
    .filter((row) => !row.path.startsWith("/wp-json/"));

  const unmappedRows = uniqueOldRows
    .filter((row) => !currentPathSet.has(row.path))
    .sort((a, b) => a.path.localeCompare(b.path, "en"));

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const output = buildOutput({
    oldSitemapIndexUrl: OLD_SITEMAP_INDEX_URL,
    totalOldUrls: uniqueOldRows.length,
    totalCurrentPaths: currentPathSet.size,
    unmappedRows,
    failedSitemaps: oldData.failedSitemaps,
    fetchedChildSitemaps: oldData.childSitemaps.length,
  });
  fs.writeFileSync(OUTPUT_FILE, output, "utf8");

  console.log(`Saved: ${OUTPUT_FILE}`);
  console.log(`Unmapped old URLs: ${unmappedRows.length}`);
}

main().catch((error) => {
  console.error("Failed to export unmapped URLs.");
  console.error(error);
  process.exit(1);
});
