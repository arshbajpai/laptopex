import { normalizePincode } from "@/utils/checkoutRules";

export const LOCATION_SOURCE = {
  gps: "gps",
  ip: "ip",
  manual: "manual",
};

const LOCATION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const LOCATION_UPDATED_EVENT_NAME = "laptopex:location-updated";

const COOKIE_KEYS = {
  city: "city",
  state: "state",
  pincode: "pincode",
  locationSource: "location_source",
};

const ALLOWED_SOURCES = new Set(Object.values(LOCATION_SOURCE));

let ensureLocationPromise = null;

function isBrowser() {
  return typeof window !== "undefined" && typeof document !== "undefined";
}

function normalizeCity(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(/\s+/g, " ").trim();
}

function normalizeState(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(/\s+/g, " ").trim();
}

function parseCookieString() {
  if (!isBrowser()) {
    return {};
  }

  return document.cookie.split(";").reduce((accumulator, entry) => {
    const [rawKey, ...rest] = entry.split("=");
    const key = String(rawKey || "").trim();
    if (!key) {
      return accumulator;
    }
    accumulator[key] = decodeURIComponent(rest.join("=") || "");
    return accumulator;
  }, {});
}

function writeCookie(name, value) {
  if (!isBrowser()) {
    return;
  }

  const encodedValue = encodeURIComponent(String(value || ""));
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie =
    `${name}=${encodedValue}; Max-Age=${LOCATION_COOKIE_MAX_AGE_SECONDS}; Path=/; SameSite=Lax` +
    secure;
}

function normalizeLocationSource(value) {
  const source = typeof value === "string" ? value.trim().toLowerCase() : "";
  return ALLOWED_SOURCES.has(source) ? source : "";
}

function normalizeLocationPayload(value) {
  const source = normalizeLocationSource(value?.locationSource);
  const city = normalizeCity(value?.city);
  const state = normalizeState(value?.state || value?.region);
  const pincode = normalizePincode(value?.pincode);

  if (!source || !city) {
    return null;
  }

  return {
    city,
    state,
    pincode: pincode || "",
    locationSource: source,
  };
}

export function getLocationUpdatedEventName() {
  return LOCATION_UPDATED_EVENT_NAME;
}

export function readLocationFromCookies() {
  if (!isBrowser()) {
    return null;
  }

  const cookieMap = parseCookieString();
  return normalizeLocationPayload({
    city: cookieMap[COOKIE_KEYS.city],
    state: cookieMap[COOKIE_KEYS.state],
    pincode: cookieMap[COOKIE_KEYS.pincode],
    locationSource: cookieMap[COOKIE_KEYS.locationSource],
  });
}

export function saveLocationToCookies(value) {
  const normalized = normalizeLocationPayload(value);
  if (!normalized || !isBrowser()) {
    return null;
  }

  writeCookie(COOKIE_KEYS.city, normalized.city);
  writeCookie(COOKIE_KEYS.state, normalized.state);
  writeCookie(COOKIE_KEYS.pincode, normalized.pincode);
  writeCookie(COOKIE_KEYS.locationSource, normalized.locationSource);

  window.dispatchEvent(
    new CustomEvent(LOCATION_UPDATED_EVENT_NAME, {
      detail: normalized,
    }),
  );

  return normalized;
}

async function parseLocationApiResponse(response, fallbackSource) {
  if (!response.ok) {
    return null;
  }

  const data = await response.json().catch(() => ({}));
  return normalizeLocationPayload({
    city: data?.location?.city,
    state: data?.location?.state,
    pincode: data?.location?.pincode,
    locationSource: data?.location?.locationSource || fallbackSource,
  });
}

async function fetchLocationFromPublicIpProviders() {
  const endpoints = [
    "https://ipapi.co/json/",
    "https://ipwho.is/",
    "https://ipinfo.io/json",
  ];

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        continue;
      }

      const payload = await response.json().catch(() => ({}));
      if (payload?.success === false) {
        continue;
      }

      const normalized = normalizeLocationPayload({
        city: payload?.city || payload?.region || "",
        state:
          payload?.region ||
          payload?.regionName ||
          payload?.state ||
          payload?.province ||
          payload?.region_name ||
          "",
        pincode: payload?.postal || payload?.zip || payload?.postal_code || "",
        locationSource: LOCATION_SOURCE.ip,
      });

      if (normalized) {
        return normalized;
      }
    } catch {
      // Try next provider.
    }
  }

  return null;
}

export async function fetchLocationFromIp() {
  if (!isBrowser()) {
    return null;
  }

  return fetchLocationFromPublicIpProviders();
}

export async function fetchLocationFromCoordinates(latitude, longitude) {
  if (!isBrowser()) {
    return null;
  }

  if (!Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude))) {
    return null;
  }

  const params = new URLSearchParams({
    lat: String(latitude),
    lng: String(longitude),
  });

  try {
    const response = await fetch(`/api/location/reverse?${params.toString()}`, {
      method: "GET",
      cache: "no-store",
    });
    return parseLocationApiResponse(response, LOCATION_SOURCE.gps);
  } catch {
    return null;
  }
}

export async function fetchCityFromPincode(pincode) {
  if (!isBrowser()) {
    return "";
  }

  const normalizedPincode = normalizePincode(pincode);
  if (!normalizedPincode) {
    return "";
  }

  try {
    const response = await fetch(
      `/api/location/pincode?pincode=${encodeURIComponent(normalizedPincode)}`,
      {
        method: "GET",
        cache: "no-store",
      },
    );

    if (!response.ok) {
      return "";
    }

    const data = await response.json().catch(() => ({}));
    return normalizeCity(data?.city || "");
  } catch {
    return "";
  }
}

export function requestBrowserGpsCoordinates() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Geolocation is not supported by this browser."));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: Number(position?.coords?.latitude),
          longitude: Number(position?.coords?.longitude),
        });
      },
      (error) => reject(error),
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  });
}

export async function requestAndPersistGpsLocation({ fallbackToIp = false } = {}) {
  try {
    const coordinates = await requestBrowserGpsCoordinates();
    const gpsLocation = await fetchLocationFromCoordinates(
      coordinates.latitude,
      coordinates.longitude,
    );
    if (gpsLocation) {
      return {
        location: saveLocationToCookies({
          ...gpsLocation,
          locationSource: LOCATION_SOURCE.gps,
        }),
        resolvedFrom: LOCATION_SOURCE.gps,
      };
    }
  } catch {
    // Permission denied or browser error.
  }

  if (fallbackToIp) {
    const ipLocation = await fetchLocationFromIp();
    if (ipLocation) {
      return {
        location: saveLocationToCookies({
          ...ipLocation,
          locationSource: LOCATION_SOURCE.ip,
        }),
        resolvedFrom: LOCATION_SOURCE.ip,
      };
    }
  }

  return {
    location: readLocationFromCookies(),
    resolvedFrom: "",
  };
}

export async function ensureLocationCookies() {
  const existing = readLocationFromCookies();
  if (existing) {
    return existing;
  }

  if (!isBrowser()) {
    return null;
  }

  if (ensureLocationPromise) {
    return ensureLocationPromise;
  }

  ensureLocationPromise = (async () => {
    const ipLocation = await fetchLocationFromIp();
    if (!ipLocation) {
      return null;
    }

    return (
      saveLocationToCookies({
        ...ipLocation,
        locationSource: LOCATION_SOURCE.ip,
      }) || null
    );
  })();

  const result = await ensureLocationPromise;
  ensureLocationPromise = null;
  return result;
}
