/**
 * Server-side IP → coarse location lookup for the geo-detecting NCR landing page.
 *
 * There is no geoip package in this project and the app is self-hosted (no Vercel
 * edge geo headers), so we look up the visitor IP against the same three public
 * providers already trusted client-side in utils/locationClient.js — but here we
 * pass the visitor IP explicitly (client code only ever resolved the browser IP).
 *
 * Kept deliberately defensive: private/loopback IPs and any provider failure or
 * timeout return null, and the caller falls back to the neutral "Delhi NCR" variant.
 * Results are cached in-process by IP to avoid hammering free-tier rate limits.
 */

const LOOKUP_TIMEOUT_MS = 800;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const CACHE_MAX_ENTRIES = 500;

// Module-level cache (persists for the life of the server process).
const cache = new Map(); // ip -> { value, expiresAt }

function isPrivateOrLoopback(ip) {
  if (!ip || ip === "unknown") {
    return true;
  }
  const value = String(ip).trim().toLowerCase();
  return (
    value === "::1" ||
    value === "localhost" ||
    value.startsWith("127.") ||
    value.startsWith("10.") ||
    value.startsWith("192.168.") ||
    value.startsWith("169.254.") ||
    value.startsWith("fc") ||
    value.startsWith("fd") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(value)
  );
}

function readCache(ip) {
  const hit = cache.get(ip);
  if (!hit) {
    return undefined;
  }
  if (hit.expiresAt < Date.now()) {
    cache.delete(ip);
    return undefined;
  }
  return hit.value;
}

function writeCache(ip, value) {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(ip, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) {
      return null;
    }
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalizeResult(city, region, lat, lng, postal) {
  const cityText = String(city || "").trim();
  if (!cityText && lat == null) {
    return null;
  }
  return {
    city: cityText,
    region: String(region || "").trim(),
    lat: toNumber(lat),
    lng: toNumber(lng),
    postal: String(postal || "").trim(),
  };
}

async function fromIpapi(ip) {
  const data = await fetchJson(`https://ipapi.co/${encodeURIComponent(ip)}/json/`);
  if (!data || data.error) {
    return null;
  }
  return normalizeResult(data.city, data.region, data.latitude, data.longitude, data.postal);
}

async function fromIpwho(ip) {
  const data = await fetchJson(`https://ipwho.is/${encodeURIComponent(ip)}`);
  if (!data || data.success === false) {
    return null;
  }
  return normalizeResult(data.city, data.region, data.latitude, data.longitude, data.postal);
}

async function fromIpinfo(ip) {
  const data = await fetchJson(`https://ipinfo.io/${encodeURIComponent(ip)}/json`);
  if (!data || data.error) {
    return null;
  }
  const [lat, lng] = String(data.loc || "").split(",");
  return normalizeResult(data.city, data.region, lat, lng, data.postal);
}

/**
 * @param {string} ip visitor IP (from utils/requestIp.js getRequestIp)
 * @returns {Promise<{city,region,lat,lng,postal}|null>}
 */
export async function lookupCityFromIp(ip) {
  if (isPrivateOrLoopback(ip)) {
    return null;
  }

  const cached = readCache(ip);
  if (cached !== undefined) {
    return cached;
  }

  let result = null;
  for (const provider of [fromIpapi, fromIpwho, fromIpinfo]) {
    // eslint-disable-next-line no-await-in-loop
    result = await provider(ip);
    if (result && (result.city || result.lat != null)) {
      break;
    }
  }

  writeCache(ip, result);
  return result;
}
