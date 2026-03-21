import connectToDatabase from "@/lib/mongodb";
import Redirect, { REDIRECT_STATUS_VALUES, REDIRECT_TYPE_VALUES } from "@/models/Redirect";
import NotFoundLog from "@/models/NotFoundLog";

const DEFAULT_REDIRECT_TYPE = 301;
const DEFAULT_REDIRECT_STATUS = "active";
const REDIRECT_CACHE_TTL_MS = 60 * 1000;

function normalizeText(value) {
  return String(value || "").trim();
}

function isAbsoluteUrl(value) {
  return /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(value);
}

function decodePathnameSafely(value) {
  let result = String(value || "");

  // Requests can arrive with encoded or double-encoded unicode slugs.
  // Decode up to 2 passes so redirect matching stays stable.
  for (let index = 0; index < 2; index += 1) {
    try {
      const decoded = decodeURIComponent(result);
      if (decoded === result) {
        break;
      }
      result = decoded;
    } catch {
      break;
    }
  }

  return result;
}

function normalizeKnownMojibake(value) {
  const input = String(value || "");
  if (!input) {
    return "";
  }

  // Some proxies/clients can surface the rupee sign as cp1252 mojibake.
  return input.replace(/â‚¹/g, "₹");
}

function toPathname(value) {
  const input = normalizeText(value);
  if (!input) {
    return "";
  }

  let candidate = input;
  if (isAbsoluteUrl(candidate)) {
    try {
      const parsed = new URL(candidate);
      candidate = parsed.pathname || "/";
    } catch {
      candidate = input;
    }
  } else if (candidate.startsWith("//")) {
    try {
      const parsed = new URL(`https:${candidate}`);
      candidate = parsed.pathname || "/";
    } catch {
      candidate = input;
    }
  }

  candidate = candidate.split("#")[0] || "";
  candidate = candidate.split("?")[0] || "";
  candidate = decodePathnameSafely(candidate);
  candidate = normalizeKnownMojibake(candidate);
  candidate = candidate.replace(/\/{2,}/g, "/");

  if (!candidate.startsWith("/")) {
    candidate = `/${candidate}`;
  }

  if (candidate.length > 1 && candidate.endsWith("/")) {
    candidate = candidate.slice(0, -1);
  }

  return candidate;
}

function parseRedirectType(value) {
  const parsed = Number.parseInt(String(value ?? DEFAULT_REDIRECT_TYPE), 10);
  if (REDIRECT_TYPE_VALUES.includes(parsed)) {
    return parsed;
  }
  return DEFAULT_REDIRECT_TYPE;
}

function parseRedirectStatus(value) {
  const normalized = normalizeText(value).toLowerCase();
  if (REDIRECT_STATUS_VALUES.includes(normalized)) {
    return normalized;
  }
  return DEFAULT_REDIRECT_STATUS;
}

function getRedirectCacheStore() {
  if (!globalThis.__laptopexRedirectCacheStore) {
    globalThis.__laptopexRedirectCacheStore = {
      loadedAt: 0,
      items: new Map(),
    };
  }

  return globalThis.__laptopexRedirectCacheStore;
}

function toExcludeIdQuery(excludeId) {
  const id = normalizeText(excludeId);
  if (!id) {
    return {};
  }
  return { _id: { $ne: id } };
}

export function normalizeRedirectPath(value) {
  return toPathname(value);
}

export function normalizeRedirectInput(raw, options = {}) {
  const oldUrl = normalizeRedirectPath(raw?.oldUrl);
  const redirectType = parseRedirectType(raw?.redirectType);
  const status = parseRedirectStatus(raw?.status ?? options.defaultStatus);
  const newUrl = redirectType === 410 ? "" : normalizeRedirectPath(raw?.newUrl);

  return {
    oldUrl,
    newUrl,
    redirectType,
    status,
  };
}

export function toRedirectPayload(doc) {
  return {
    id: doc?._id?.toString?.() || "",
    oldUrl: normalizeRedirectPath(doc?.oldUrl),
    newUrl: normalizeRedirectPath(doc?.newUrl),
    redirectType: parseRedirectType(doc?.redirectType),
    status: parseRedirectStatus(doc?.status),
    hitsCount: Number(doc?.hitsCount) || 0,
    createdBy: doc?.createdBy ? String(doc.createdBy) : "",
    createdAt: doc?.createdAt ? new Date(doc.createdAt).toISOString() : "",
    updatedAt: doc?.updatedAt ? new Date(doc.updatedAt).toISOString() : "",
  };
}

export async function validateRedirectInput(raw, options = {}) {
  const normalized = normalizeRedirectInput(raw, options);
  const errors = [];
  const warnings = [];

  if (!normalized.oldUrl) {
    errors.push("Old URL is required.");
  }

  if (normalized.oldUrl === "/") {
    errors.push("Root URL (/) cannot be used as old URL.");
  }

  if (normalized.redirectType !== 410 && !normalized.newUrl) {
    errors.push("New URL is required for 301 and 302 redirects.");
  }

  if (normalized.redirectType !== 410 && normalized.oldUrl === normalized.newUrl) {
    errors.push("Old URL and new URL cannot be the same.");
  }

  if (normalized.redirectType !== 410 && normalized.newUrl === "/") {
    warnings.push(
      "Redirecting to homepage is usually a poor SEO practice. Prefer relevant destination URLs.",
    );
  }

  if (errors.length > 0) {
    return { errors, warnings, value: normalized };
  }

  await connectToDatabase();
  const excludeQuery = toExcludeIdQuery(options.excludeId);

  const existingOldUrl = await Redirect.exists({
    oldUrl: normalized.oldUrl,
    ...excludeQuery,
  });
  if (existingOldUrl) {
    errors.push("Old URL already exists.");
  }

  if (normalized.status === "active" && normalized.redirectType !== 410) {
    const targetIsRedirect = await Redirect.exists({
      oldUrl: normalized.newUrl,
      status: "active",
      ...excludeQuery,
    });
    if (targetIsRedirect) {
      errors.push(
        "Redirect chain detected. Selected New URL already redirects elsewhere. Use final destination URL.",
      );
    }

    const incomingRedirect = await Redirect.exists({
      newUrl: normalized.oldUrl,
      status: "active",
      redirectType: { $in: [301, 302] },
      ...excludeQuery,
    });
    if (incomingRedirect) {
      errors.push(
        "Redirect chain detected. Another redirect already points to this Old URL.",
      );
    }

    const reverseLoop = await Redirect.exists({
      oldUrl: normalized.newUrl,
      newUrl: normalized.oldUrl,
      status: "active",
      redirectType: { $in: [301, 302] },
      ...excludeQuery,
    });
    if (reverseLoop) {
      errors.push("Redirect loop detected between old and new URLs.");
    }
  }

  return {
    errors,
    warnings,
    value: normalized,
  };
}

export function invalidateRedirectCache() {
  const cache = getRedirectCacheStore();
  cache.loadedAt = 0;
  cache.items = new Map();
}

async function loadRedirectCache() {
  await connectToDatabase();
  const docs = await Redirect.find({ status: "active" })
    .select("_id oldUrl newUrl redirectType status")
    .lean();

  const map = new Map();
  for (const doc of docs) {
    const oldUrl = normalizeRedirectPath(doc?.oldUrl);
    if (!oldUrl || oldUrl === "/") {
      continue;
    }

    map.set(oldUrl, {
      id: doc?._id?.toString?.() || "",
      oldUrl,
      newUrl: normalizeRedirectPath(doc?.newUrl),
      redirectType: parseRedirectType(doc?.redirectType),
      status: parseRedirectStatus(doc?.status),
    });
  }

  const cache = getRedirectCacheStore();
  cache.items = map;
  cache.loadedAt = Date.now();
}

export async function getRedirectFromCache(pathname, options = {}) {
  const normalizedPath = normalizeRedirectPath(pathname);
  if (!normalizedPath || normalizedPath === "/") {
    return null;
  }

  const cache = getRedirectCacheStore();
  const now = Date.now();
  const shouldRefresh =
    options.forceRefresh === true ||
    now - cache.loadedAt > REDIRECT_CACHE_TTL_MS ||
    cache.loadedAt === 0;

  if (shouldRefresh) {
    await loadRedirectCache();
  }

  return cache.items.get(normalizedPath) || null;
}

export async function incrementRedirectHits(redirectId) {
  const id = normalizeText(redirectId);
  if (!id) {
    return;
  }

  await connectToDatabase();
  await Redirect.updateOne(
    { _id: id },
    {
      $inc: { hitsCount: 1 },
      $set: { updatedAt: new Date() },
    },
  );
}

export async function log404Hit(pathname) {
  const url = normalizeRedirectPath(pathname);
  if (!url || url === "/") {
    return null;
  }

  await connectToDatabase();
  return NotFoundLog.findOneAndUpdate(
    { url },
    {
      $inc: { hits: 1 },
      $set: { lastHit: new Date() },
      $setOnInsert: { url },
    },
    {
      upsert: true,
      returnDocument: "after",
      setDefaultsOnInsert: true,
    },
  ).lean();
}
