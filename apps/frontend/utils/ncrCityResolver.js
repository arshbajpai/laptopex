/**
 * Resolve a coarse {city, region, lat, lng, postal} location (from geoIpServer.js
 * or a cookie) to one of the five NCR city keys, or null (→ neutral "Delhi NCR").
 *
 * Three NCR-scoped, conservative matchers are tried in confidence order. Each is
 * inherently NCR-specific (the name/PIN tables list only NCR values; coordinates
 * must fall within MAX_NCR_RADIUS_KM of a city centroid), so a match already means
 * "this is NCR" — no separate region gate is needed, and a noisy/empty city string
 * never blocks a valid postal- or coordinate-based match:
 *   1. Direct city-name match (handles Gurugram / Greater Noida / Dwarka aliases).
 *   2. Postal (PIN) prefix match.
 *   3. Nearest of the five centroids by haversine, within a sane radius.
 * No matcher hits → null (render the neutral hub; never guess an NCR city).
 */

import { NCR_CITY_KEYS } from "@/config/ncr-lp-content";

const CENTROIDS = {
  gurgaon: { lat: 28.4595, lng: 77.0266 },
  noida: { lat: 28.5355, lng: 77.391 },
  delhi: { lat: 28.6139, lng: 77.209 },
  ghaziabad: { lat: 28.6692, lng: 77.4538 },
  faridabad: { lat: 28.4089, lng: 77.3178 },
};

// Max distance (km) from an NCR centroid to still count as that city.
const MAX_NCR_RADIUS_KM = 45;

const NAME_ALIASES = {
  gurgaon: "gurgaon",
  gurugram: "gurgaon",
  manesar: "gurgaon",
  noida: "noida",
  "greater noida": "noida",
  "greater noida west": "noida",
  "noida extension": "noida",
  delhi: "delhi",
  "new delhi": "delhi",
  "delhi cantonment": "delhi",
  dwarka: "delhi",
  rohini: "delhi",
  ghaziabad: "ghaziabad",
  indirapuram: "ghaziabad",
  vaishali: "ghaziabad",
  faridabad: "faridabad",
  ballabgarh: "faridabad",
};

function normalizeName(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function fromName(city) {
  const key = normalizeName(city);
  if (!key) {
    return null;
  }
  if (NAME_ALIASES[key]) {
    return NAME_ALIASES[key];
  }
  // Loose contains match (e.g. "Gurgaon District").
  const found = Object.keys(NAME_ALIASES).find((alias) => key.includes(alias));
  return found ? NAME_ALIASES[found] : null;
}

function fromPostal(postal) {
  const pin = String(postal || "").replace(/\D/g, "");
  if (pin.length < 3) {
    return null;
  }
  if (pin.startsWith("110")) return "delhi";
  if (pin.startsWith("122")) return "gurgaon";
  if (pin.startsWith("121")) return "faridabad";
  if (pin.startsWith("2013")) return "noida";
  if (pin.startsWith("201")) return "ghaziabad";
  return null;
}

function haversineKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function fromCoordinates(lat, lng) {
  if (lat == null || lng == null) {
    return null;
  }
  const point = { lat: Number(lat), lng: Number(lng) };
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) {
    return null;
  }
  let best = null;
  let bestKm = Infinity;
  for (const key of NCR_CITY_KEYS) {
    const km = haversineKm(point, CENTROIDS[key]);
    if (km < bestKm) {
      bestKm = km;
      best = key;
    }
  }
  return bestKm <= MAX_NCR_RADIUS_KM ? best : null;
}

/**
 * @param {{city?:string, region?:string, state?:string, lat?:number, lng?:number, postal?:string}} location
 * @returns {string|null} an NCR city key, or null for the neutral hub
 */
export function resolveNcrCityVariant(location = {}) {
  if (!location || typeof location !== "object") {
    return null;
  }

  // 1. Direct name match (Gurugram / Greater Noida / Dwarka aliases handled).
  const byName = fromName(location.city);
  if (byName) {
    return byName;
  }

  // 2. Postal (PIN) prefix — works even when the city string is empty/noisy.
  const byPostal = fromPostal(location.postal);
  if (byPostal) {
    return byPostal;
  }

  // 3. Nearest centroid within radius.
  return fromCoordinates(location.lat, location.lng);
}
